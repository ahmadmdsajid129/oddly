"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DeskSketch } from "../ui/DeskSketch";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { feature } from "topojson-client";
import {
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Vector3,
  Quaternion,
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  DirectionalLight,
  MeshPhongMaterial,
  Points,
  PointsMaterial,
} from "three";
import landTopology from "world-atlas/countries-110m.json";
import { countries } from "@oddly/shared/atlas";
import type { Tools } from "./atlas";
const codes = new Map(countries.map(([id, code]) => [id, code]));
const countryCode = (p: object) => codes.get(Number((p as { id?: string }).id));
import type { GlobeArc, GlobeRegionHeat, UserOrbitLine } from "@oddly/api-client";
import { GLOBE_COLORS, getLaneSkin } from "./globePalette";
import {
  aggregatePinCounts,
  approxLocalTime,
  distanceKm,
  subsolarPoint,
  type AggregatedPin,
} from "./globeMath";
import type { TwinRevealData } from "./TwinGlobeMap";

/* Land polygons, computed once per module load (bundled, no network). */
const LAND: object[] = (
  feature(
    landTopology as unknown as Parameters<typeof feature>[0],
    (landTopology as unknown as { objects: { countries: Parameters<typeof feature>[1] } }).objects
      .countries
  ) as unknown as { features: object[] }
).features;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
type ArcKind =
  | "twinBase"
  | "twin"
  | "orbit"
  | "orbitGlow"
  | "keep"
  | "keepGlow"
  | "superTwin"
  | "antiTwin"
  | "reveal"
  | "tour";

interface ArcDatum {
  id: string;
  kind: ArcKind;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  count: number;
}

interface RingDatum {
  lat: number;
  lng: number;
  kind: "pin" | "me" | "twin" | "heat" | "superStar";
  heatCount?: number;
}

interface Pov {
  lat: number;
  lng: number;
  altitude: number;
}

interface Controls {
  autoRotate: boolean;
  autoRotateSpeed: number;
  enablePan: boolean;
  enableZoom: boolean;
  minDistance: number;
  maxDistance: number;
  rotateSpeed: number;
  zoomSpeed: number;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface TwinGlobeCanvasProps {
  tools?: Tools;
  arcs: GlobeArc[];
  userOrbits: UserOrbitLine[];
  lane?: string;
  replayToken?: number;
  twinReveal?: TwinRevealData;
  superTwinArcs?: GlobeArc[];
  antiTwinArc?: GlobeArc | null;
  regionHeat?: GlobeRegionHeat[];
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

const AUTO_ROTATE_RESUME_MS = 4000;

function latLngToVec3(lat: number, lng: number, radius: number): [number, number, number] {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  ];
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */
export default function TwinGlobeCanvas({
  arcs,
  tools,
  userOrbits,
  lane,
  replayToken,
  twinReveal,
  superTwinArcs = [],
  antiTwinArc = null,
  regionHeat = [],
}: TwinGlobeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const reduced = usePrefersReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [globeReady, setGlobeReady] = useState(false);
  const [activePin, setActivePin] = useState<string | null>(null);
  const [showRevealCard, setShowRevealCard] = useState(Boolean(twinReveal));
  const [tourIndex, setTourIndex] = useState<number | null>(null);
  const [paused, pause] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  const [constellation, setConstellation] = useState(false);

  const skin = useMemo(() => getLaneSkin(lane), [lane]);

  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanupControls = useRef<(() => void) | null>(null);
  const initialAppliedRef = useRef(false);
  const revealPlayedRef = useRef(false);
  const prevReplayTokenRef = useRef<number | undefined>(replayToken);

  /* ---- Aggregate unique active regions (sorted by match count desc, max 12 labels) ---- */
  const { allPins: pins, labeledPins } = useMemo(() => aggregatePinCounts(arcs, 12), [arcs]);

  /* ---- Top 8 arcs for Cinematic Replay ---- */
  const tourArcs = useMemo(() => [...arcs].sort((a, b) => b.count - a.count).slice(0, 8), [arcs]);
  const activeTourArc = tourIndex !== null ? (tourArcs[tourIndex] ?? null) : null;

  /* ---- One arc layer: base + comets + orbits + reveal + active tour highlight ---- */
  const arcData = useMemo<ArcDatum[]>(() => {
    const out: ArcDatum[] = [];
    for (const a of arcs) {
      const base = {
        startLat: a.from_coords[0],
        startLng: a.from_coords[1],
        endLat: a.to_coords[0],
        endLng: a.to_coords[1],
        count: a.count,
      };
      out.push({ id: `base-${a.id}`, kind: "twinBase", ...base });
      out.push({ id: `twin-${a.id}`, kind: "twin", ...base });
    }
    for (const uo of userOrbits) {
      const base = {
        startLat: uo.user_coords[0],
        startLng: uo.user_coords[1],
        endLat: uo.partner_coords[0],
        endLng: uo.partner_coords[1],
        count: 0,
      };
      if (uo.is_keep) {
        out.push({ id: `keep-glow-${uo.orbit_id}`, kind: "keepGlow", ...base });
        out.push({ id: `keep-${uo.orbit_id}`, kind: "keep", ...base });
      } else {
        out.push({ id: `glow-${uo.orbit_id}`, kind: "orbitGlow", ...base });
        out.push({ id: `orbit-${uo.orbit_id}`, kind: "orbit", ...base });
      }
    }
    for (const st of superTwinArcs) {
      out.push({
        id: `super-${st.id}`,
        kind: "superTwin",
        startLat: st.from_coords[0],
        startLng: st.from_coords[1],
        endLat: st.to_coords[0],
        endLng: st.to_coords[1],
        count: st.count,
      });
    }
    if (antiTwinArc) {
      out.push({
        id: `anti-${antiTwinArc.id}`,
        kind: "antiTwin",
        startLat: antiTwinArc.from_coords[0],
        startLng: antiTwinArc.from_coords[1],
        endLat: antiTwinArc.to_coords[0],
        endLng: antiTwinArc.to_coords[1],
        count: antiTwinArc.count,
      });
    }
    if (twinReveal?.meCoords && twinReveal?.twinCoords) {
      out.push({
        id: "twin-reveal-arc",
        kind: "reveal",
        startLat: twinReveal.meCoords[0],
        startLng: twinReveal.meCoords[1],
        endLat: twinReveal.twinCoords[0],
        endLng: twinReveal.twinCoords[1],
        count: 0,
      });
    }
    if (tools?.flight)
      out.push({
        id: tools.flight.id,
        kind: "tour",
        startLat: tools.flight.from[0],
        startLng: tools.flight.from[1],
        endLat: tools.flight.to[0],
        endLng: tools.flight.to[1],
        count: 0,
      });
    if (activeTourArc) {
      out.push({
        id: `tour-${activeTourArc.id}`,
        kind: "tour",
        startLat: activeTourArc.from_coords[0],
        startLng: activeTourArc.from_coords[1],
        endLat: activeTourArc.to_coords[0],
        endLng: activeTourArc.to_coords[1],
        count: activeTourArc.count,
      });
    }
    return out;
  }, [arcs, userOrbits, superTwinArcs, antiTwinArc, twinReveal, activeTourArc, tools?.flight]);

  /* ---- Rings data: pin pulses + reveal beacons + region heat glow (GL-12) + Super Twin star (GL-09) ---- */
  const ringsData = useMemo<RingDatum[]>(() => {
    const list: RingDatum[] = [];
    for (const h of regionHeat) {
      if (h.count >= 20) {
        list.push({ lat: h.coords[0], lng: h.coords[1], kind: "heat", heatCount: h.count });
      }
    }
    for (const st of superTwinArcs) {
      list.push({ lat: st.to_coords[0], lng: st.to_coords[1], kind: "superStar" });
    }
    if (!reduced) {
      for (const p of pins) {
        list.push({ lat: p.lat, lng: p.lng, kind: "pin" });
      }
      if (twinReveal?.meCoords) {
        list.push({ lat: twinReveal.meCoords[0], lng: twinReveal.meCoords[1], kind: "me" });
      }
      if (twinReveal?.twinCoords) {
        list.push({ lat: twinReveal.twinCoords[0], lng: twinReveal.twinCoords[1], kind: "twin" });
      }
    }
    return list;
  }, [reduced, pins, twinReveal, regionHeat, superTwinArcs]);

  /* ---- Opening POV (fills ~80% of card height) ---- */
  const initialPov = useMemo<Pov>(() => {
    const first = userOrbits[0];
    if (first) {
      return {
        lat: first.user_coords[0],
        lng: first.user_coords[1],
        altitude: 1.85,
      };
    }
    if (pins.length > 0) {
      const lat = pins.reduce((s, p) => s + p.lat, 0) / pins.length;
      const lng = pins.reduce((s, p) => s + p.lng, 0) / pins.length;
      return { lat, lng, altitude: 1.85 };
    }
    return { lat: 20, lng: 78, altitude: 1.85 };
  }, [userOrbits, pins]);
  const initialPovRef = useRef(initialPov);
  initialPovRef.current = initialPov;

  /* ---- Measure container ---- */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setSize({ w: Math.round(width), h: Math.round(height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const hunting = !!tools?.hidden;
  const focus = tools?.focus,
    flight = tools?.flight;
  useEffect(() => {
    if (!globeReady || !focus) return;
    // Hold the ticket still after the player asks for directions.
    if (hunting) pause(true);
    const [lat, lng] = focus.coords;
    setConstellation(false);
    globeRef.current?.pointOfView({ lat, lng, altitude: 1.85 }, reducedRef.current ? 0 : 650);
  }, [focus, globeReady, hunting]);

  // Folded paper plane rides a great-circle route. No React updates per frame.
  useEffect(() => {
    const globe = globeRef.current;
    if (!globe || !globeReady || !flight || reduced) return;
    const scene = globe.scene();
    const a = new Vector3(...latLngToVec3(...flight.from, 1)),
      b = new Vector3(...latLngToVec3(...flight.to, 1));
    if (a.distanceTo(b) < 0.001) return;
    const turn = new Quaternion().setFromUnitVectors(a, b),
      rotation = new Quaternion();
    const planeGeo = new BufferGeometry();
    planeGeo.setAttribute(
      "position",
      new BufferAttribute(
        new Float32Array([0, 7, 0, -5, -4, 0, 0, -2, 2, 0, 7, 0, 0, -2, 2, 5, -4, 0]),
        3
      )
    );
    planeGeo.addGroup(0, 3, 0);
    planeGeo.addGroup(3, 3, 1);
    const materials = [GLOBE_COLORS.sun, GLOBE_COLORS.coral].map(
      (color) => new MeshBasicMaterial({ color, side: DoubleSide })
    );
    const plane = new Mesh(planeGeo, materials);
    scene.add(plane);
    const radial = new Vector3(),
      tangent = new Vector3(),
      axis = new Vector3(turn.x, turn.y, turn.z).normalize();
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 2200);
      rotation.identity().slerp(turn, t);
      radial.copy(a).applyQuaternion(rotation);
      plane.position.copy(radial).multiplyScalar(104 + 16 * Math.sin(Math.PI * t));
      plane.up.copy(tangent.crossVectors(axis, radial).normalize());
      plane.lookAt(0, 0, 0);
      if (t < 1) raf = requestAnimationFrame(tick);
      else plane.visible = false;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      scene.remove(plane);
      planeGeo.dispose();
      materials.forEach((m) => m.dispose());
    };
  }, [globeReady, flight, reduced]);
  const labels = useMemo(
    () =>
      tools?.hidden
        ? [
            ...labeledPins,
            { name: "Ticket", count: -1, lat: tools.hidden[0], lng: tools.hidden[1] },
          ]
        : labeledPins,
    [tools?.hidden, labeledPins]
  );
  /* ---- Globe material ---- */
  const globeMaterial = useMemo(
    () =>
      new MeshPhongMaterial({
        color: GLOBE_COLORS.lavender,
        emissive: GLOBE_COLORS.lilac,
        emissiveIntensity: 0.1,
        shininess: 0.5,
      }),
    []
  );

  /* ---- Globe ready: controls ---- */
  const handleReady = useCallback(() => {
    const g = globeRef.current;
    if (!g) return;

    g.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const c = g.controls() as Controls;
    c.enablePan = false;
    c.enableZoom = true;
    c.minDistance = 160;
    c.maxDistance = 480;
    c.rotateSpeed = 0.6;
    c.zoomSpeed = 0.7;
    c.autoRotateSpeed = 0.45;
    c.autoRotate = false;

    const onStart = () => {
      setTourIndex(null);
      c.autoRotate = false;
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
    };
    const onEnd = () => {
      if (reducedRef.current) return;
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
      resumeTimer.current = setTimeout(() => {
        c.autoRotate = !pausedRef.current && !reducedRef.current;
      }, AUTO_ROTATE_RESUME_MS);
    };
    c.addEventListener("start", onStart);
    c.addEventListener("end", onEnd);
    cleanupControls.current = () => {
      c.removeEventListener("start", onStart);
      c.removeEventListener("end", onEnd);
    };

    setGlobeReady(true);
  }, []);

  /* ---- Step 1: Apply opening POV after globe is ready AND sized, before autoRotate ---- */
  useEffect(() => {
    if (!globeReady || !size || initialAppliedRef.current) return;
    const g = globeRef.current;
    if (!g) return;

    const raf = requestAnimationFrame(() => {
      g.pointOfView(initialPovRef.current, 0);
      initialAppliedRef.current = true;
      const c = g.controls() as Controls | undefined;
      if (c) {
        c.autoRotate = !reducedRef.current && !pausedRef.current;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [globeReady, size]);

  /* ---- 4.1 Star-field (THREE.Points on radius ~900, 1200 desktop / 500 mobile) ---- */
  const hasSize = Boolean(size);
  const isNarrowScreen = (size?.w ?? 0) < 640;
  useEffect(() => {
    if (!globeReady || !hasSize) return;
    const g = globeRef.current;
    if (!g) return;

    const scene = g.scene();
    const starCount = isNarrowScreen ? 500 : 1200;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const tints = [
      [1, 0.97, 0.94], // cream/white
      [0.8, 0.75, 1], // lilac
      [1, 0.82, 0.25], // sun
    ];

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 880 + Math.random() * 60;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const t = tints[i % tints.length]!;
      colors[i * 3] = t[0];
      colors[i * 3 + 1] = t[1];
      colors[i * 3 + 2] = t[2];
    }

    const geom = new BufferGeometry();
    geom.setAttribute("position", new BufferAttribute(positions, 3));
    geom.setAttribute("color", new BufferAttribute(colors, 3));

    const mat = new PointsMaterial({
      size: 2.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true,
    });

    const stars = new Points(geom, mat);
    scene.add(stars);

    let rafId = 0;
    const animate = (time: number) => {
      if (!document.hidden && !reducedRef.current) {
        mat.opacity = 0.72 + 0.18 * Math.sin(time * 0.0014);
        stars.rotation.y = time * 0.000015;
      }
      rafId = requestAnimationFrame(animate);
    };
    if (!reducedRef.current) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      scene.remove(stars);
      geom.dispose();
      mat.dispose();
    };
  }, [globeReady, hasSize, isNarrowScreen]);

  /* ---- 4.2 Day & Night real-time subsolar directional lighting (night >= 60% readable) ---- */
  useEffect(() => {
    if (!globeReady) return;
    const g = globeRef.current;
    if (!g) return;

    const scene = g.scene();
    const ambient = new AmbientLight(0xffffff, 0.75);
    const sunLight = new DirectionalLight(0xfff8f0, 0.45);
    scene.add(ambient);
    scene.add(sunLight);

    const updateSun = () => {
      if (document.hidden) return;
      const sun = subsolarPoint(new Date());
      const [x, y, z] = latLngToVec3(sun.lat, sun.lng, 400);
      sunLight.position.set(x, y, z);
    };
    updateSun();

    const timer = setInterval(updateSun, 60_000);
    return () => {
      clearInterval(timer);
      scene.remove(ambient);
      scene.remove(sunLight);
    };
  }, [globeReady]);

  /* ---- 4.6 Twin Reveal one-shot camera fly ---- */
  useEffect(() => {
    if (twinReveal) setShowRevealCard(true);
    if (!globeReady || !twinReveal || revealPlayedRef.current) return;
    revealPlayedRef.current = true;

    const g = globeRef.current;
    if (!g || !twinReveal.meCoords || !twinReveal.twinCoords) return;

    if (!reducedRef.current) {
      g.pointOfView({ lat: twinReveal.meCoords[0], lng: twinReveal.meCoords[1], altitude: 1.9 }, 0);
      const t = setTimeout(() => {
        g.pointOfView(
          { lat: twinReveal.twinCoords![0], lng: twinReveal.twinCoords![1], altitude: 1.65 },
          2000
        );
      }, 250);
      return () => clearTimeout(t);
    }
  }, [globeReady, twinReveal]);

  /* ---- 4.7 Cinematic Replay Tour ---- */
  useEffect(() => {
    if (replayToken === undefined || replayToken === prevReplayTokenRef.current) {
      return;
    }
    prevReplayTokenRef.current = replayToken;
    if (!globeReady || tourArcs.length === 0) return;

    let cancelled = false;
    let idx = 0;

    const runStep = () => {
      if (cancelled) return;
      if (idx >= tourArcs.length) {
        setTourIndex(null);
        if (!reducedRef.current) {
          globeRef.current?.pointOfView(initialPovRef.current, 900);
        }
        return;
      }

      const arc = tourArcs[idx]!;
      setTourIndex(idx);

      if (!reducedRef.current) {
        const midLat = (arc.from_coords[0] + arc.to_coords[0]) / 2;
        const midLng = (arc.from_coords[1] + arc.to_coords[1]) / 2;
        const km = distanceKm(arc.from_coords, arc.to_coords);
        const altitude = clamp(1.5 + km / 12000, 1.6, 2.4);
        globeRef.current?.pointOfView({ lat: midLat, lng: midLng, altitude }, 700);
      }

      idx += 1;
      setTimeout(runStep, 1600);
    };

    runStep();
    return () => {
      cancelled = true;
    };
  }, [replayToken, globeReady, tourArcs]);

  // Respect live change of reduced-motion
  useEffect(() => {
    const c = globeRef.current?.controls() as Controls | undefined;
    if (c && initialAppliedRef.current) c.autoRotate = !reduced && !paused;
  }, [reduced, paused]);

  // Cleanup on unmount
  useEffect(
    () => () => {
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
      cleanupControls.current?.();
    },
    []
  );

  /* ---- Camera actions ---- */
  const flyTo = useCallback((pin: AggregatedPin) => {
    setTourIndex(null);
    setActivePin((cur) => (cur === pin.name ? null : pin.name));
    globeRef.current?.pointOfView({ lat: pin.lat, lng: pin.lng, altitude: 1.5 }, 800);
  }, []);

  const zoom = useCallback((factor: number) => {
    setTourIndex(null);
    const g = globeRef.current;
    if (!g) return;
    const p = g.pointOfView();
    g.pointOfView(
      {
        lat: p.lat,
        lng: p.lng,
        altitude: clamp(p.altitude * factor, 0.5, 4),
      },
      350
    );
  }, []);

  const reset = useCallback(() => {
    setTourIndex(null);
    setActivePin(null);
    globeRef.current?.pointOfView(initialPovRef.current, 800);
  }, []);

  /* ---- Accessors ---- */
  const arcColor = useCallback(
    (d: object): string | string[] => {
      switch ((d as ArcDatum).kind) {
        case "keep":
          return skin.accent;
        case "keepGlow":
          return skin.accentGlow;
        case "orbit":
          return skin.accent;
        case "orbitGlow":
          return skin.accentGlow;
        case "superTwin":
          return [GLOBE_COLORS.sun, "#FFF8F0"];
        case "antiTwin":
          return [GLOBE_COLORS.ink, GLOBE_COLORS.coral];
        case "reveal":
          return [GLOBE_COLORS.sun, GLOBE_COLORS.coral];
        case "tour":
          return GLOBE_COLORS.sun;
        case "twinBase":
          return constellation ? "rgba(255,248,240,0.35)" : "rgba(238,234,254,0.22)";
        default:
          return constellation
            ? [GLOBE_COLORS.cream, GLOBE_COLORS.sun]
            : [GLOBE_COLORS.lavender, skin.accent];
      }
    },
    [skin, constellation]
  );

  const arcStroke = useCallback(
    (d: object): number => {
      const a = d as ArcDatum;
      if (a.kind === "keep") return 1.5;
      if (a.kind === "keepGlow") return 2.8;
      if (a.kind === "orbit") return 0.9;
      if (a.kind === "orbitGlow") return 2.2;
      if (a.kind === "superTwin") return 1.3;
      if (a.kind === "antiTwin") return 0.7;
      if (a.kind === "reveal" || a.kind === "tour") return 1.4;
      if (a.kind === "twinBase") return constellation ? 0.45 : 0.25;
      return clamp(0.35 + 0.12 * Math.log10(Math.max(a.count, 20)), 0.4, 0.85);
    },
    [constellation]
  );

  const createLabelElement = useCallback(
    (d: object) => {
      const pin = d as AggregatedPin;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.style.background = GLOBE_COLORS.cream;
      btn.style.color = GLOBE_COLORS.ink;
      btn.style.border = `2px solid ${GLOBE_COLORS.ink}`;
      btn.style.borderRadius = "10px";
      btn.style.padding = "2px 7px";
      btn.style.fontWeight = "800";
      btn.style.fontSize = "11px";
      btn.style.whiteSpace = "nowrap";
      btn.style.boxShadow = `2px 2px 0 ${GLOBE_COLORS.ink}`;
      btn.style.cursor = "pointer";
      btn.style.transition = "opacity 150ms ease";
      btn.textContent = `${pin.name} · ${pin.count}`;
      if (pin.count === -1) {
        btn.textContent = "\u2727";
        btn.setAttribute("aria-label", "Find the lost ticket");
        Object.assign(btn.style, {
          width: "44px",
          height: "44px",
          background: GLOBE_COLORS.sun,
          borderStyle: "dashed",
          fontSize: "22px",
        });
        btn.onclick = (e) => {
          e.stopPropagation();
          tools?.find();
        };
        return btn;
      }
      btn.onclick = (e) => {
        e.stopPropagation();
        flyTo(pin);
        tools?.select(pin.name);
      };
      return btn;
    },
    [flyTo, tools?.find, tools?.select]
  );

  const revealDistance =
    twinReveal?.meCoords && twinReveal?.twinCoords
      ? distanceKm(twinReveal.meCoords, twinReveal.twinCoords)
      : null;
  const revealTime = twinReveal?.twinCoords
    ? approxLocalTime(new Date(), twinReveal.twinCoords[1])
    : null;

  return (
    <>
      <div
        ref={wrapRef}
        className="absolute inset-x-0 top-0 bottom-16 cursor-grab active:cursor-grabbing"
      >
        {size && (
          <Globe
            ref={globeRef}
            width={size.w}
            height={size.h}
            backgroundColor="rgba(0,0,0,0)"
            rendererConfig={{ antialias: true, alpha: true }}
            onGlobeReady={handleReady}
            globeMaterial={globeMaterial}
            showGlobe={!constellation}
            /* Atmosphere */
            showAtmosphere={!constellation}
            atmosphereColor={skin.accent}
            atmosphereAltitude={0.2}
            /* Land as filled polygons (hidden in Constellation mode GL-14) */
            polygonsData={constellation ? [] : LAND}
            polygonCapColor={(p) => tools?.paint.get(countryCode(p) ?? "") ?? skin.landCap}
            polygonLabel={(p) =>
              escapeHtml((p as { properties: { name: string } }).properties.name)
            }
            onPolygonClick={(p) => {
              const code = countryCode(p);
              if (code && tools) tools.select(code);
            }}
            polygonsTransitionDuration={0}
            polygonSideColor={() => skin.landSide}
            polygonStrokeColor={() => GLOBE_COLORS.ink}
            polygonAltitude={0.012}
            /* Twin arcs + comets + orbits + keeps + super twin + anti twin + reveal + tour */
            arcsData={arcData}
            arcStartLat="startLat"
            arcStartLng="startLng"
            arcEndLat="endLat"
            arcEndLng="endLng"
            arcColor={arcColor}
            arcStroke={arcStroke}
            arcAltitudeAutoScale={0.45}
            arcDashLength={(d) => {
              const k = (d as ArcDatum).kind;
              if (k === "antiTwin") return 0.08;
              if (k === "twin" && !reduced) return 0.18;
              if ((k === "orbit" || k === "keep") && !reduced) return 0.7;
              return 1;
            }}
            arcDashGap={(d) => {
              const k = (d as ArcDatum).kind;
              if (k === "antiTwin") return 0.16;
              if (k === "twin" && !reduced) return 0.82;
              if ((k === "orbit" || k === "keep") && !reduced) return 0.3;
              return 0;
            }}
            arcDashAnimateTime={(d) => {
              if (reduced) return 0;
              const k = (d as ArcDatum).kind;
              if (k === "twin" || k === "superTwin") return 2800;
              if (k === "orbit" || k === "keep") return 5000;
              return 0;
            }}
            arcsTransitionDuration={600}
            /* Region pins */
            pointsData={pins}
            pointLat="lat"
            pointLng="lng"
            pointColor={() => (constellation ? GLOBE_COLORS.sun : GLOBE_COLORS.coral)}
            pointAltitude={0.014}
            pointRadius={(d) => ((d as AggregatedPin).name === activePin ? 0.8 : 0.55)}
            pointResolution={16}
            pointLabel={(d) =>
              `<div style="background:${GLOBE_COLORS.cream};color:${GLOBE_COLORS.ink};border:2px solid ${GLOBE_COLORS.ink};border-radius:10px;padding:3px 8px;font-weight:800;font-size:12px">${escapeHtml(
                `${(d as AggregatedPin).name} (${(d as AggregatedPin).count})`
              )}</div>`
            }
            onPointClick={(d) => {
              flyTo(d as AggregatedPin);
              tools?.select((d as AggregatedPin).name);
            }}
            /* Top-12 floating sticker labels (hidden on far side) */
            htmlElementsData={labels}
            htmlLat="lat"
            htmlLng="lng"
            htmlAltitude={0.03}
            htmlElement={createLabelElement}
            htmlElementVisibilityModifier={(el, isVisible) => {
              el.tabIndex = isVisible ? 0 : -1;
              el.style.opacity = isVisible ? "1" : "0";
              el.style.pointerEvents = isVisible ? "auto" : "none";
            }}
            /* Pulse rings under pins & reveal beacons */
            ringsData={ringsData}
            ringLat="lat"
            ringLng="lng"
            ringColor={(d: object) => (t: number) => {
              const kind = (d as RingDatum).kind;
              if (kind === "superStar") return `rgba(255,210,63,${1 - t})`;
              if (kind === "heat") return `rgba(255,107,94,${0.55 * (1 - t)})`;
              if (kind === "twin") return `rgba(255,107,94,${1 - t})`;
              if (kind === "me") return `rgba(108,76,241,${1 - t})`;
              return skin.accentGlow.replace(/[\d.]+\)$/, `${1 - t})`);
            }}
            ringMaxRadius={(d: object) => {
              const r = d as RingDatum;
              if (r.kind === "heat")
                return clamp(3 + Math.log10(Math.max(r.heatCount ?? 20, 20)) * 2.5, 4, 9);
              if (r.kind === "superStar") return 5.5;
              return r.kind === "pin" ? 4 : 6;
            }}
            ringPropagationSpeed={1.4}
            ringRepeatPeriod={1800}
          />
        )}

        {/* Selected pin tooltip */}
        {activePin && (
          <div className="absolute bottom-3 left-3 bg-paper px-3 py-1.5 rounded-m border-[2px] border-ink shadow-sticker text-xs font-display font-extrabold text-ink">
            📍 {activePin}
          </div>
        )}

        {/* Cinematic tour stop chip */}
        {activeTourArc && (
          <div className="absolute top-12 left-1/2 -translate-x-1/2 bg-paper px-3 py-1.5 rounded-m border-[2px] border-ink shadow-sticker text-xs font-display font-extrabold text-ink text-center w-max max-w-[90%]">
            {activeTourArc.from_region} and {activeTourArc.to_region}, {activeTourArc.count} twins
          </div>
        )}

        {/* Twin Reveal sticker card */}
        {twinReveal && showRevealCard && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-xs bg-paper p-3 rounded-m border-[2px] border-ink shadow-sticker text-xs font-display text-ink space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold">
                {twinReveal.alias} &middot; {Math.round(twinReveal.similarity * 100)}%
              </span>
              <button
                type="button"
                aria-label="Close twin reveal card"
                onClick={() => setShowRevealCard(false)}
                className="min-w-[44px] min-h-[44px] rounded border border-ink bg-cream font-extrabold leading-none"
              >
                ×
              </button>
            </div>
            {twinReveal.twinCoords ? (
              <p className="text-[11px] font-body text-muted">
                {twinReveal.twinRegion}
                {revealDistance !== null ? ` · ${revealDistance.toLocaleString()} km` : ""}
                {revealTime ? ` · ${revealTime}` : ""}
              </p>
            ) : (
              <p className="text-[11px] font-body text-muted">Location hidden for privacy</p>
            )}
          </div>
        )}
      </div>
      <div
        role="group"
        aria-label="Globe controls"
        className="absolute bottom-0 inset-x-0 h-16 px-2 pb-1 flex items-center justify-center gap-2 min-[375px]:gap-3 sm:gap-4"
      >
        {(
          [
            {
              label: constellation ? "Earth" : "Stars",
              caption: constellation ? "Earth" : "Stars",
              kind: constellation ? "globe" : "starChart",
              active: constellation,
              run: () => setConstellation((c) => !c),
            },
            {
              label: paused ? "Resume rotation" : "Pause rotation",
              caption: paused ? "Spin" : "Pause",
              kind: paused ? "resumeSpin" : "pauseSpin",
              active: paused,
              run: () => pause(!paused),
            },
            { label: "Zoom in", kind: "zoomIn", run: () => zoom(0.7) },
            { label: "Zoom out", kind: "zoomOut", run: () => zoom(1.4) },
            { label: "Reset view", kind: "resetView", caption: "Reset", run: reset },
          ] as const
        ).map(({ label, kind, run, ...rest }) => {
          if (reduced && (kind === "pauseSpin" || kind === "resumeSpin")) return null;
          const caption = "caption" in rest ? rest.caption : undefined;
          return (
            <button
              key={kind === "globe" ? "starChart" : kind === "resumeSpin" ? "pauseSpin" : kind}
              type="button"
              title={label}
              aria-label={label}
              aria-pressed={kind === "starChart" || kind === "globe" ? constellation : undefined}
              onClick={run}
              className={
                "group flex flex-col sm:flex-row items-center justify-center h-12 w-11 min-[375px]:w-12 rounded-m border-[2.5px] border-ink shadow-sticker sticker-press text-ink font-display font-extrabold " +
                (caption ? "sm:w-auto sm:px-3 sm:gap-2 " : "") +
                ("active" in rest && rest.active ? "bg-mint" : "bg-cream hover:bg-paper")
              }
            >
              <DeskSketch
                kind={kind}
                className={
                  "motion-safe:transition-transform motion-safe:group-hover:-rotate-6 " +
                  (caption ? "size-6 sm:size-8" : "size-8")
                }
              />
              {caption && <span className="text-[10px] leading-tight sm:text-sm">{caption}</span>}
            </button>
          );
        })}
      </div>
      {/* Gesture hint */}
      <div className="pointer-events-none absolute top-3 left-3 hidden lg:block rounded-full border-[2px] border-ink bg-paper/90 px-3 py-1 text-[11px] font-display font-extrabold text-ink">
        Drag to spin · Scroll to zoom
      </div>

      {/* Keyboard / screen-reader access to the regions */}
      <ul className="sr-only">
        {pins.map((p) => (
          <li key={p.name}>
            <button type="button" onClick={() => flyTo(p)}>
              Focus region {p.name}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { feature } from "topojson-client";
import { MeshPhongMaterial } from "three";
import landTopology from "world-atlas/land-110m.json";
import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";

/* ------------------------------------------------------------------ */
/* Palette (same sticker-pop tokens as the rest of the app)            */
/* ------------------------------------------------------------------ */
const C = {
  cream: "#FFF8F0",
  ink: "#14123A",
  violet: "#6C4CF1",
  mint: "#3DDBB0",
  coral: "#FF6B5E",
  lavender: "#EEEAFE",
  lilac: "#CDBFFF",
} as const;

/* Land polygons, computed once per module load (bundled, no network). */
const LAND: object[] = (
  feature(
    landTopology as unknown as Parameters<typeof feature>[0],
    (landTopology as unknown as { objects: { land: Parameters<typeof feature>[1] } }).objects.land
  ) as unknown as { features: object[] }
).features;

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
type ArcKind = "twin" | "orbit" | "orbitGlow";

interface ArcDatum {
  id: string;
  kind: ArcKind;
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  count: number;
}

interface PinDatum {
  name: string;
  lat: number;
  lng: number;
}

interface Pov {
  lat: number;
  lng: number;
  altitude: number;
}

/** The slice of three's OrbitControls that we touch. */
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
  arcs: GlobeArc[];
  userOrbits: UserOrbitLine[];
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

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));

const AUTO_ROTATE_RESUME_MS = 4000;

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */
export default function TwinGlobeCanvas({
  arcs,
  userOrbits,
}: TwinGlobeCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const reduced = usePrefersReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [activePin, setActivePin] = useState<string | null>(null);

  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cleanupControls = useRef<(() => void) | null>(null);

  /* ---- Gather unique active regions (same logic as the flat map) ---- */
  const pins = useMemo<PinDatum[]>(() => {
    const pinMap = new Map<string, PinDatum>();
    for (const arc of arcs) {
      if (!pinMap.has(arc.from_region)) {
        pinMap.set(arc.from_region, {
          name: arc.from_region,
          lat: arc.from_coords[0],
          lng: arc.from_coords[1],
        });
      }
      if (!pinMap.has(arc.to_region)) {
        pinMap.set(arc.to_region, {
          name: arc.to_region,
          lat: arc.to_coords[0],
          lng: arc.to_coords[1],
        });
      }
    }
    return Array.from(pinMap.values());
  }, [arcs]);

  /* ---- One arc layer: community arcs + user orbits (glow + core) ---- */
  const arcData = useMemo<ArcDatum[]>(() => {
    const out: ArcDatum[] = arcs.map((a) => ({
      id: `twin-${a.id}`,
      kind: "twin",
      startLat: a.from_coords[0],
      startLng: a.from_coords[1],
      endLat: a.to_coords[0],
      endLng: a.to_coords[1],
      count: a.count,
    }));
    for (const uo of userOrbits) {
      const base = {
        startLat: uo.user_coords[0],
        startLng: uo.user_coords[1],
        endLat: uo.partner_coords[0],
        endLng: uo.partner_coords[1],
        count: 0,
      };
      out.push({ id: `glow-${uo.orbit_id}`, kind: "orbitGlow", ...base });
      out.push({ id: `orbit-${uo.orbit_id}`, kind: "orbit", ...base });
    }
    return out;
  }, [arcs, userOrbits]);

  /* ---- Where the camera starts ---- */
  const initialPov = useMemo<Pov>(() => {
    const first = userOrbits[0];
    if (first) {
      return {
        lat: first.user_coords[0],
        lng: first.user_coords[1],
        altitude: 1.9,
      };
    }
    if (pins.length > 0) {
      const lat = pins.reduce((s, p) => s + p.lat, 0) / pins.length;
      const lng = pins.reduce((s, p) => s + p.lng, 0) / pins.length;
      return { lat, lng, altitude: 1.9 };
    }
    return { lat: 20, lng: 78, altitude: 1.9 };
  }, [userOrbits, pins]);
  const initialPovRef = useRef(initialPov);
  initialPovRef.current = initialPov;

  /* ---- Measure the container ---- */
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

  /* ---- Globe material (passed as prop in react-globe.gl@2.38.0) ---- */
  const globeMaterial = useMemo(
    () =>
      new MeshPhongMaterial({
        color: C.lavender,
        emissive: C.lilac,
        emissiveIntensity: 0.1,
        shininess: 0.5,
      }),
    []
  );

  /* ---- Globe ready: controls, camera ---- */
  const handleReady = useCallback(() => {
    const g = globeRef.current;
    if (!g) return;

    g.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    const c = g.controls() as Controls;
    c.enablePan = false;
    c.enableZoom = true;
    c.minDistance = 160; // closest zoom
    c.maxDistance = 480; // farthest zoom
    c.rotateSpeed = 0.6;
    c.zoomSpeed = 0.7;
    c.autoRotateSpeed = 0.45;
    c.autoRotate = !reducedRef.current;

    // Pause the idle spin while the user is dragging; resume after a pause
    const onStart = () => {
      c.autoRotate = false;
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
    };
    const onEnd = () => {
      if (reducedRef.current) return;
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
      resumeTimer.current = setTimeout(() => {
        c.autoRotate = true;
      }, AUTO_ROTATE_RESUME_MS);
    };
    c.addEventListener("start", onStart);
    c.addEventListener("end", onEnd);
    cleanupControls.current = () => {
      c.removeEventListener("start", onStart);
      c.removeEventListener("end", onEnd);
    };

    g.pointOfView(initialPovRef.current, 0);
  }, []);

  // Respect a live change of the reduced-motion setting
  useEffect(() => {
    const c = globeRef.current?.controls() as Controls | undefined;
    if (c) c.autoRotate = !reduced;
  }, [reduced]);

  // Cleanup on unmount
  useEffect(
    () => () => {
      if (resumeTimer.current) clearTimeout(resumeTimer.current);
      cleanupControls.current?.();
    },
    []
  );

  /* ---- Camera actions ---- */
  const flyTo = useCallback((pin: PinDatum) => {
    setActivePin((cur) => (cur === pin.name ? null : pin.name));
    globeRef.current?.pointOfView(
      { lat: pin.lat, lng: pin.lng, altitude: 1.5 },
      800
    );
  }, []);

  const zoom = useCallback((factor: number) => {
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
    setActivePin(null);
    globeRef.current?.pointOfView(initialPovRef.current, 800);
  }, []);

  /* ---- Accessors ---- */
  const arcColor = useCallback((d: object): string | string[] => {
    switch ((d as ArcDatum).kind) {
      case "orbit":
        return C.violet;
      case "orbitGlow":
        return "rgba(108,76,241,0.28)";
      default:
        return ["rgba(20,18,58,0.8)", "rgba(61,219,176,0.95)"];
    }
  }, []);

  const arcStroke = useCallback((d: object): number => {
    const a = d as ArcDatum;
    if (a.kind === "orbit") return 0.9;
    if (a.kind === "orbitGlow") return 2.2;
    return clamp(0.25 + 0.12 * Math.log10(Math.max(a.count, 20)), 0.3, 0.7);
  }, []);

  const isTwin = (d: object) => (d as ArcDatum).kind === "twin";

  return (
    <div
      ref={wrapRef}
      className="absolute inset-0 cursor-grab active:cursor-grabbing"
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
          /* Atmosphere */
          showAtmosphere
          atmosphereColor={C.violet}
          atmosphereAltitude={0.2}
          /* Land as filled polygons */
          polygonsData={LAND}
          polygonCapColor={() => "#CDBFFF"}
          polygonSideColor={() => "rgba(108,76,241,0.35)"}
          polygonStrokeColor={() => "#14123A"}
          polygonAltitude={0.012}
          /* Twin arcs + your orbits */
          arcsData={arcData}
          arcStartLat="startLat"
          arcStartLng="startLng"
          arcEndLat="endLat"
          arcEndLng="endLng"
          arcColor={arcColor}
          arcStroke={arcStroke}
          arcAltitudeAutoScale={0.45}
          arcDashLength={(d) => (isTwin(d) ? 0.4 : 1)}
          arcDashGap={(d) => (isTwin(d) ? 0.2 : 0)}
          arcDashAnimateTime={(d) => (isTwin(d) && !reduced ? 3500 : 0)}
          arcsTransitionDuration={600}
          /* Region pins */
          pointsData={pins}
          pointLat="lat"
          pointLng="lng"
          pointColor={() => C.coral}
          pointAltitude={0.012}
          pointRadius={(d) => ((d as PinDatum).name === activePin ? 0.8 : 0.55)}
          pointResolution={16}
          pointLabel={(d) =>
            `<div style="background:${C.cream};color:${C.ink};border:2px solid ${C.ink};border-radius:10px;padding:3px 8px;font-weight:800;font-size:12px">${escapeHtml(
              (d as PinDatum).name
            )}</div>`
          }
          onPointClick={(d) => flyTo(d as PinDatum)}
          /* Pulse rings under each pin */
          ringsData={reduced ? [] : pins}
          ringLat="lat"
          ringLng="lng"
          ringColor={() => (t: number) => `rgba(108,76,241,${1 - t})`}
          ringMaxRadius={4}
          ringPropagationSpeed={1.4}
          ringRepeatPeriod={1800}
        />
      )}

      {/* Selected pin tooltip (same as before) */}
      {activePin && (
        <div className="absolute bottom-3 left-3 bg-paper px-3 py-1.5 rounded-m border-[2px] border-ink shadow-sticker text-xs font-display font-extrabold text-ink">
          📍 {activePin}
        </div>
      )}

      {/* Zoom controls (44px touch targets) */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-2">
        {[
          { label: "Zoom in", text: "+", onClick: () => zoom(0.7) },
          { label: "Zoom out", text: "−", onClick: () => zoom(1.4) },
          { label: "Reset view", text: "⟲", onClick: reset },
        ].map((b) => (
          <button
            key={b.label}
            type="button"
            aria-label={b.label}
            onClick={b.onClick}
            className="h-11 w-11 grid place-items-center bg-paper rounded-m border-[2px] border-ink shadow-sticker font-display font-extrabold text-ink text-lg leading-none active:translate-y-px"
          >
            {b.text}
          </button>
        ))}
      </div>

      {/* Gesture hint */}
      <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 hidden sm:block rounded-full border-[2px] border-ink bg-paper/90 px-3 py-1 text-[11px] font-display font-extrabold text-ink">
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
    </div>
  );
}


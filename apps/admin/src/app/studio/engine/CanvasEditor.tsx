"use client";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Axis3D, Eraser, Focus, Hand, Image as ImageIcon, Lightbulb, LocateFixed, MousePointer2, Move, Music2, Orbit,
  PenTool, Pencil, Palette, PersonStanding, Play, RotateCw, Ruler, Scale3D, SlidersHorizontal, Smartphone, Trash2,
  Video, ZoomIn, ZoomOut, type LucideIcon,
} from "lucide-react";
import { colors } from "@oddly/ui-tokens";
import {
  WIDTH,
  HEIGHT,
  DEPTH,
  inkTokens,
  illustratedProps,
  shapeKinds,
  newObject,
  contains,
  compileProject,
  searchShortProof,
  EngineSession,
  InkGesture,
  inkLength,
  hitSpatial,
  hitStage,
  spatialDelta,
  sceneTap,
  createStageView,
  panStageView,
  hasJumpControl,
  stageCameras,
  stageMeshes,
  stagePlane,
  type EngineProject,
  type EngineScene,
  type EngineObject,
  type EngineFrame,
  type EngineProof,
  type LiveInput,
  type StageView,
} from "@oddly/shared/engine";
import {
  paintEngine,
  canvasPoint,
  playEngineSounds,
  PinchTracker,
} from "@oddly/shared/engine-render";
import { ArtworkProperties, AssetWorkshop } from "./AssetWorkshop";
import { SceneMedia } from "./SceneMedia";
import { StudioMenu } from "./StudioMenu";
import { StudioObjectIcon, studioObjectType } from "./StudioObjectIcon";
import { CharacterTools } from "./CharacterTools";
import { grabGizmo, paintGizmos, transformGizmo, type GizmoDrag, type TransformTool } from "./ViewportGizmos";
import { button, panel, TextField, Select, NumberField, freshId } from "./LogicEditor";
const directions = ["left", "right", "up", "down", "forward", "back", "jump", "wait"] as const;
const nums = [
  "x",
  "y",
  "width",
  "height",
  "rotation",
  "scale",
  "layer",
  "vx",
  "vy",
  "gravity",
  "friction",
  "bounce",
] as const;
const ranges = {
  x: [0, WIDTH],
  y: [0, HEIGHT],
  width: [4, WIDTH],
  height: [4, HEIGHT],
  rotation: [-360, 360],
  scale: [25, 200],
  layer: [0, 63],
  vx: [-100, 100],
  vy: [-100, 100],
  gravity: [-10, 10],
  friction: [0, 100],
  bounce: [0, 100],
} as const;
export function Inspector({
  o,
  s,
  p,
  change,
  duplicate,
  remove,
}: {
  o?: EngineObject;
  s: EngineScene;
  p: EngineProject;
  change: (patch: Partial<EngineObject>) => void;
  duplicate: () => void;
  remove: () => void;
}) {
  if (!o)
    return (
      <section className={panel}>
        <div className="studio-inspector-empty">
          <SlidersHorizontal size={24} strokeWidth={1.5} aria-hidden="true" />
          <h3>Select an object</h3>
          <p>Pick an object in the scene or hierarchy to see its properties.</p>
        </div>
      </section>
    );
  const character = p.assets.find((asset) => asset.id === o.asset && asset.kind === "character");
  const type = studioObjectType(o, p.assets);
  const numericField = (key: (typeof nums)[number]) => (
    <NumberField key={key} label={key} value={o[key]} min={ranges[key][0]} max={ranges[key][1]}
      onChange={(value) => change({ [key]: value })} />
  );
  return (
    <section className="studio-properties">
      <div className="studio-object-heading">
        <span className="studio-object-preview">
          <StudioObjectIcon shape={o.shape} mesh={o.mesh} importedCharacter={!!character} size={21} />
        </span>
        <div className="min-w-0"><h3 className="truncate" title={o.name}>{o.name}</h3><p>{type} · layer {o.layer}</p></div>
        <button className={button + " admin-action-danger studio-icon"} onClick={remove} aria-label="Delete" title="Delete object">
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="studio-property-group">
        <TextField
          label="Object name"
          value={o.name}
          max={40}
          onChange={(name) => change({ name })}
        />
        <TextField label="Object label" value={o.label} onChange={(label) => change({ label })} />
      </div>
      <section className="studio-property-group">
        <h3><Axis3D size={15} aria-hidden="true" /> Transform</h3>
        <div className="grid grid-cols-2 gap-2">
          {nums.slice(0, 7).filter((key) => !s.volume || s.camera || key !== "rotation").map(numericField)}
          {s.volume && <>
            <NumberField label="Depth position (Z)" value={o.z ?? 110} min={0} max={DEPTH} onChange={(z) => change({ z })} />
            <NumberField label="Object depth" value={o.depth ?? 48} min={4} max={DEPTH} onChange={(depth) => change({ depth })} />
          </>}
        </div>
      </section>
      <section className="studio-property-group">
        <h3><Palette size={15} aria-hidden="true" /> Appearance</h3>
        {!s.volume && <ArtworkProperties object={o} change={change} />}

        {!s.volume && <Select label="Illustrated prop" value={o.prop ?? "none"}
          items={["none", ...illustratedProps] as const}
          onChange={(prop) => change({ prop: prop === "none" ? undefined : prop })} />}
        {s.camera && o.shape !== "text" && <div className="grid grid-cols-2 gap-2">
          {character?.kind === "character" ?
            <Select label="Animation clip" value={String(o.characterClip)} items={character.clips.map(({ name }, index) =>
              ({ value: String(index), label: name }))} onChange={(index) => change({ characterClip: Number(index) })} /> :
            <Select label="3D mesh" value={o.mesh ?? "box"} items={stageMeshes} onChange={(mesh) => change({ mesh })} />}
          <NumberField label="Turn around Y" value={o.yaw ?? 0} min={-360} max={360} onChange={(yaw) => change({ yaw })} />
          <NumberField label="Tilt around X" value={o.pitch ?? 0} min={-360} max={360} onChange={(pitch) => change({ pitch })} />
        </div>}
        {s.camera && character?.kind === "character" && <fieldset className="grid gap-2 border border-line p-2">
          <legend className="px-1 text-sm font-semibold">Animation states</legend>
          {(["idle", "walk", "jump"] as const).map((state) => <Select key={state}
            label={state[0]!.toUpperCase() + state.slice(1) + " clip"} value={String(o.animations?.[state] ?? "")}
            items={[{ value: "", label: "Use default clip" }, ...character.clips.map(({ name }, index) =>
              ({ value: String(index), label: name }))]}
            onChange={(clip) => {
              const next = { ...o.animations };
              if (clip === "") delete next[state];
              else next[state] = Number(clip);
              change({ animations: Object.keys(next).length ? next : undefined });
            }} />)}
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={!!o.jumpHeight} disabled={s.objects.some((item) => item.id !== o.id && item.jumpHeight)}
              onChange={(e) => change(e.target.checked ? { jumpHeight: 68, physics: true } : { jumpHeight: undefined })} />
            Enable Jump control
          </label>
          {o.jumpHeight && <NumberField label="Jump height" value={o.jumpHeight} min={20} max={120}
            onChange={(jumpHeight) => change({ jumpHeight })} />}
        </fieldset>}
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={!!o.announce} onChange={(e) => change({ announce: e.target.checked })} />
          Show this caption below the player canvas
        </label>
        <Select
          label="Shape"
          value={o.shape}
          items={s.volume ? ["rectangle", "text"] as const : shapeKinds}
          onChange={(shape) => change({ shape })}
        />
        {!s.volume && ["path", "image"].includes(o.shape) && (
          <Select
            label="Asset"
            value={o.asset ?? ""}
            items={[
              { value: "", label: "Select asset" },
              ...p.assets
                .filter((a) => a.kind === o.shape)
                .map((a) => ({ value: a.id, label: a.name })),
            ]}
            onChange={(asset) => change({ asset: asset || undefined })}
          />
        )}
        <div className="grid grid-cols-2 gap-2">
          <Select
            label="Fill"
            value={o.fill}
            items={inkTokens}
            onChange={(fill) => change({ fill })}
          />
          <Select
            label="Outline"
            value={o.stroke}
            items={inkTokens}
            onChange={(stroke) => change({ stroke })}
          />
        </div>
      </section>
      <section className="studio-property-group">
        <h3><Lightbulb size={15} aria-hidden="true" /> Lighting</h3>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={!!o.lamp} onChange={(e) =>
            change({ lamp: e.target.checked ? { radius: 125, strength: 100 } : undefined })} />
          Emits light
        </label>
        {o.lamp && <div className="grid grid-cols-2 gap-2">
          <NumberField label="Lamp radius" value={o.lamp.radius} min={20} max={450}
            onChange={(radius) => change({ lamp: { ...o.lamp!, radius } })} />
          <NumberField label="Lamp intensity" value={o.lamp.strength} min={15} max={100}
            onChange={(strength) => change({ lamp: { ...o.lamp!, strength } })} />
          {s.camera && <label className="col-span-full flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={!!o.lamp.shadows} onChange={(event) =>
              change({ lamp: { ...o.lamp!, shadows: event.target.checked } })} />
            Lamp casts real shadows
          </label>}
        </div>}
        {s.camera && <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" checked={!!o.castsShadow} onChange={(event) => change({ castsShadow: event.target.checked })} />
          Blocks light
        </label>}
      </section>
      <section className="studio-property-group">
        <h3><SlidersHorizontal size={15} aria-hidden="true" /> Behaviour</h3>
        <div className="grid grid-cols-2 gap-2">
          {nums.slice(7).map(numericField)}
          {s.volume && <NumberField label="Depth velocity" value={o.vz ?? 0} min={-100} max={100} onChange={(vz) => change({ vz })} />}
        </div>
        <Select
          label="Group anchor"
          value={o.group ?? ""}
          items={[
            { value: "", label: "None" },
            ...s.objects
              .filter((x) => x.id !== o.id && !x.group)
              .map((x) => ({ value: x.id, label: x.name })),
          ]}
          onChange={(group) => change({ group: group || undefined })}
        />
        <div className="grid grid-cols-2 gap-1 text-xs">
          {(["interactive", "solid", "physics", "bounded"] as const).map((k) => (
            <label key={k} className="flex items-center min-h-11 gap-1">
              <input
                type="checkbox"
                checked={o[k]}
                onChange={(e) => change(k === "physics" && !e.target.checked ?
                  { physics: false, jumpHeight: undefined } : { [k]: e.target.checked })}
              />
              {k}
            </label>
          ))}
          <label className="flex items-center min-h-11 gap-1">
            <input
              type="checkbox"
              checked={!!o.visible}
              onChange={(e) => change({ visible: e.target.checked ? 1 : 0 })}
            />
            visible
          </label>
        </div>
      </section>
      <button className={button + " w-full"} onClick={duplicate}>
        Duplicate object
      </button>
    </section>
  );
}

type Tool = "select" | "pencil" | "line" | "polygon" | "eraser" | TransformTool | "orbit" | "pan";
type Point = { x: number; y: number };
const tools: Record<Tool, { name: string; icon: LucideIcon; instruction: string; shortcut?: string }> = {
  select: { name: "Select", icon: MousePointer2, instruction: "Pick an object to inspect it.", shortcut: "Q" },
  move: { name: "Move gizmo", icon: Move, instruction: "Drag an axis arrow to move the object.", shortcut: "W" },
  rotate: { name: "Rotate gizmo", icon: RotateCw, instruction: "Drag an axis ring to turn the object.", shortcut: "E" },
  scale: { name: "Scale gizmo", icon: Scale3D, instruction: "Drag an axis handle to resize the object.", shortcut: "R" },
  pencil: { name: "Pencil", icon: Pencil, instruction: "Drag to draw a freehand path." },
  line: { name: "Line", icon: Ruler, instruction: "Drag between two points to draw a straight line." },
  polygon: { name: "Polygon", icon: PenTool, instruction: "Drag an outline to close it into a filled shape." },
  eraser: { name: "Eraser", icon: Eraser, instruction: "Click or tap an object to remove it." },
  orbit: { name: "Orbit view", icon: Orbit, instruction: "Drag to turn the camera around the scene." },
  pan: { name: "Pan view", icon: Hand, instruction: "Drag to slide the camera across the scene." },
};
export function CanvasEditor({
  project,
  scene,
  selected,
  select,
  commit,
  proofs,
  onProof,
  onMessage,
  toolDock,
  insertDock,
  libraryDock,
}: {
  project: EngineProject;
  scene: EngineScene;
  selected?: string;
  select: (id?: string) => void;
  commit: (p: EngineProject) => void;
  proofs: EngineProof[];
  onProof: (p: EngineProof) => void;
  onMessage: (s: string) => void;
  toolDock?: HTMLDivElement | null;
  insertDock?: HTMLDivElement | null;
  libraryDock?: HTMLDivElement | null;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    upload = useRef<HTMLInputElement>(null),
    backdropUpload = useRef<HTMLInputElement>(null),
    characterUpload = useRef<HTMLInputElement>(null),
    audioUpload = useRef<HTMLInputElement>(null),
    videoUpload = useRef<HTMLInputElement>(null),
    run = useRef<EngineSession | null>(null);
  const soundContext = useRef<AudioContext | null>(null),
    [sound, setSound] = useState(false);
  useEffect(
    () => () => {
      void soundContext.current?.close();
    },
    []
  );
  async function toggleSound() {
    if (sound) {
      setSound(false);
      await soundContext.current?.suspend();
      return;
    }
    try {
      soundContext.current ??= new AudioContext();
      await soundContext.current.resume();
      setSound(true);
    } catch {
      onMessage("Sound is unavailable on this device.");
    }
  }
  const [tool, setTool] = useState<Tool>("select"),
    [snap, setSnap] = useState(true),
    [phone, setPhone] = useState(false),
    [frame, setFrame] = useState<EngineFrame | null>(null),
    [running, setRunning] = useState(false),
    [role, setRole] = useState(0),
    [scrub, setScrub] = useState<number | null>(null),
    [breakpoint, setBreakpoint] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [plane, setPlane] = useState<"floor" | "wall">("floor");
  const [editorView, setEditorView] = useState<"player" | NonNullable<EngineScene["camera"]>>("player");
  const [camera, setCamera] = useState<StageView>();
  const preset = scene.camera && (editorView === "player" ? scene.camera : editorView);
  const viewportCamera = preset ? camera ?? createStageView(preset) : undefined;
  const transformTool = tool === "move" || tool === "rotate" || tool === "scale" ? tool : undefined;
  const gizmo = useRef<GizmoDrag>();
  const navigation = useRef<"orbit" | "pan" | "pinch">();
  const touches = useRef(new Map<number, Point>());
  const inkGesture = useRef(new InkGesture());
  const [preview, setPreview] = useState<({ id: string } & Partial<EngineObject>) | null>(null),
    drag = useRef<{ id: string; dx: number; dy: number; dz?: number; plane?: "y" | "z"; position?: number } | null>(null),
    pointer = useRef<{ x: number; y: number } | null>(null),
    points = useRef<[number, number][]>([]),
    pinch = useRef(new PinchTracker());
  function stop() {
    run.current?.pause();
    pinch.current.reset();
    touches.current.clear();
    navigation.current = undefined;
    gizmo.current = undefined;
    drag.current = null;
    pointer.current = null;
    setPreview(null);
    run.current = null;
    setFrame(null);
    setRunning(false);
    setScrub(null);
  }
  useEffect(() => {
    stop();
    if (project.mode === "solo") setRole(0);
    return () => run.current?.pause();
  }, [project, scene.id]);
  useEffect(() => { setCamera(undefined); }, [scene.id, preset]);
  useEffect(() => {
    setTool((current) => {
      if (scene.camera && ["pencil", "line", "polygon"].includes(current)) return "select";
      if (!scene.camera && ["move", "rotate", "scale", "orbit", "pan"].includes(current)) return "select";
      if (scene.volume && !scene.camera && current !== "select" && current !== "eraser") return "select";
      return current;
    });
  }, [scene.camera, scene.volume]);
  function zoomCamera(factor: number) {
    if (preset) setCamera((previous) => {
      const base = previous ?? createStageView(preset);
      return { ...base, zoom: Math.max(0.35, Math.min(3, base.zoom * factor)) };
    });
  }
  function navigate(mode: "orbit" | "pan", dx: number, dy: number, factor = 1) {
    if (!preset) return;
    setCamera((previous) => {
      const current = previous ?? createStageView(preset);
      if (mode === "orbit") return { ...current, yaw: current.yaw - dx * .007,
        pitch: Math.max(-.55, Math.min(1.48, current.pitch + dy * .007)) };
      const zoom = Math.max(.35, Math.min(3, current.zoom * factor));
      return panStageView({ ...current, zoom }, dx, dy);
    });
  }
  function frameSelected() {
    const object = scene.objects.find((item) => item.id === selected);
    if (viewportCamera && object) {
      setCamera({ ...viewportCamera, zoom: 1.4, target: { x: object.x, y: object.y, z: object.z ?? 110 } });
    }
  }
  function updateScene(patch: Partial<EngineScene>, assets = project.assets) {
    commit({
      ...project,
      assets,
      scenes: project.scenes.map((s) => (s.id === scene.id ? { ...s, ...patch } : s)),
    });
  }
  function addObject(shape: EngineObject["shape"], asset?: string, mesh?: EngineObject["mesh"]) {
    const o = newObject(freshId("object"), shape);
    o.name = (mesh ?? shape) + " " + (scene.objects.length + 1);
    o.layer = Math.min(63, scene.objects.length + 1);
    o.asset = asset;
    if (mesh) {
      o.mesh = mesh;
      o.z = 150;
      o.depth = 75;
      if (mesh === "lantern") o.lamp = { radius: 125, strength: 100 };
    }
    if (shape === "button" || shape === "text") o.label = shape === "text" ? "Text" : "Tap me";
    updateScene({ objects: [...scene.objects, o] });
    select(o.id);
  }
  function placeCharacter(asset: Extract<EngineProject["assets"][number], { kind: "character" }>, create: boolean) {
    const assets = create ? [...project.assets, asset] : project.assets;
    if (scene.objects.length >= 48) {
      if (create) updateScene({}, assets);
      onMessage("Scene is full. Remove an object to place this character.");
      return;
    }
    const object = { ...newObject(freshId("object"), "rectangle"), name: asset.name, asset: asset.id,
      characterClip: 0, z: 150, width: 74, height: 112, depth: 60 };
    updateScene({ objects: [...scene.objects, object] }, assets);
    select(object.id);
  }
  function paint() {
    if (!canvas.current) return;
    const data = frame
      ? scrub == null
        ? frame
        : (run.current?.inspect(scrub) ?? frame)
      : {
          scene: scene.id,
          objects: scene.objects.map((o) =>
            preview?.id === o.id ? { ...o, ...preview } : o
          ),
        };
    paintEngine(canvas.current, project, data, {
      selected: frame ? undefined : selected,
      grid: !frame,
      editorGuides: !frame,
      view: frame ? undefined : viewportCamera,
      onImage: paint,
      drawing: inkGesture.current.points,
    });
    const ctx = canvas.current.getContext("2d");
    const target = data.objects.find((item) => item.id === selected);
    if (!frame && ctx && viewportCamera && transformTool && target) paintGizmos(ctx, target, viewportCamera, transformTool);
    if (!frame && ctx && points.current.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = colors.ink;
      ctx.lineWidth = 3;
      points.current.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }
  useEffect(() => {
    paint();
  });
  function begin(auto: boolean) {
    const result = compileProject(project);
    if (!result.project) {
      onMessage(result.errors.join(" · "));
      return;
    }
    stop();
    setDrawing(false);
    inkGesture.current.cancel();
    const r = new EngineSession(result.project, project.live ? 0 : role, (f) => {
      setFrame(f);
      playEngineSounds(soundContext.current, f.sounds, project.assets);
      setScrub(null);
      if (
        f.result ||
        (breakpoint && f.trace.some((t) => t.tick === f.tick && t.rule === breakpoint))
      ) {
        run.current?.pause();
        setRunning(false);
      }
    });
    run.current = r;
    setFrame(r.frame);
    if (auto) {
      r.play();
      setRunning(true);
    }
  }
  function enqueue(i: LiveInput) {
    run.current?.enqueue(project.live ? { ...i, actor: role } : i);
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = canvasPoint(e.currentTarget, e.clientX, e.clientY);
    if (drawing && frame?.ink) {
      if (inkGesture.current.start(e.pointerId, p)) e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    pointer.current = p;
    if (frame) {
      if (e.pointerType === "touch" && pinch.current.down(e.pointerId, p)) {
        enqueue({ kind: "release", ...p });
        return;
      }
      enqueue({ kind: "press", ...p });
      return;
    }
    if (viewportCamera) {
      if (e.pointerType === "touch") {
        touches.current.set(e.pointerId, p);
        if (touches.current.size > 1) {
          gizmo.current = undefined;
          drag.current = null;
          setPreview(null);
          navigation.current = "pinch";
          return;
        }
      }
      if (e.button === 1 || (e.button === 2 && e.shiftKey) || tool === "pan") {
        e.preventDefault();
        navigation.current = "pan";
        return;
      }
      if (e.button === 2 || tool === "orbit") {
        e.preventDefault();
        navigation.current = "orbit";
        return;
      }
      const target = scene.objects.find((item) => item.id === selected);
      if (transformTool && target) {
        const tolerance = (e.pointerType === "touch" ? 14 : 9) * WIDTH / e.currentTarget.clientWidth;
        const handle = grabGizmo(target, viewportCamera, transformTool, p, Math.min(30, tolerance));
        if (handle) { gizmo.current = handle; return; }
      }
    }
    if (!scene.volume && (tool === "pencil" || tool === "line" || tool === "polygon")) {
      points.current = [[p.x, p.y]];
      return;
    }
    const hit = viewportCamera ? hitStage(scene.objects, p, viewportCamera, true) :
      scene.volume ? hitSpatial(scene.objects, p.x, p.y, true) : [...scene.objects]
      .sort((a, b) => b.layer - a.layer)
      .find((o) => contains({ ...o, visible: 1 }, p.x, p.y));
    if (!hit) {
      select(undefined);
      return;
    }
    if (tool === "eraser") {
      updateScene({
        objects: scene.objects
          .filter((o) => o.id !== hit.id)
          .map((o) => (o.group === hit.id ? { ...o, group: undefined } : o)),
      });
      select(undefined);
      return;
    }
    select(hit.id);
    if (transformTool) return;
    if (viewportCamera) {
      const axis = plane === "floor" ? "y" : "z";
      const position = axis === "y" ? hit.y : hit.z ?? 110;
      const origin = stagePlane(p, viewportCamera, axis, position);
      if (origin) drag.current = { id: hit.id, dx: hit.x - origin.x, dy: hit.y - origin.y,
        dz: (hit.z ?? 110) - origin.z, plane: axis, position };
      return;
    }
    const location = scene.volume ? spatialDelta(p.x, p.y) : p;
    drag.current = { id: hit.id, dx: hit.x - location.x, dy: hit.y - location.y };
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (drawing && frame?.ink) {
      inkGesture.current.move(e.pointerId, canvasPoint(e.currentTarget, e.clientX, e.clientY));
      paint();
      return;
    }
    if (!pointer.current) return;
    const p = canvasPoint(e.currentTarget, e.clientX, e.clientY);
    if (frame) {
      if (pinch.current.active) {
        const event = pinch.current.move(e.pointerId, p);
        if (event) enqueue(event);
        return;
      }
      enqueue({ kind: "drag", ...p });
      return;
    }
    if (navigation.current === "pinch") {
      const current = touches.current;
      const a = current.get(e.pointerId), b = [...current].find(([id]) => id !== e.pointerId)?.[1];
      if (a && b) navigate("pan", (p.x - a.x) / 2, (p.y - a.y) / 2,
        Math.hypot(p.x - b.x, p.y - b.y) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)));
      if (a) current.set(e.pointerId, p);
      return;
    }
    if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, p);
    if (navigation.current) {
      navigate(navigation.current, p.x - pointer.current.x, p.y - pointer.current.y);
      pointer.current = p;
      return;
    }
    if (gizmo.current) {
      setPreview({ id: gizmo.current.object.id, ...transformGizmo(gizmo.current, p, snap) });
      return;
    }
    if (points.current.length) {
      if (tool === "line") points.current = [points.current[0]!, [p.x, p.y]];
      else if (points.current.length < 256) points.current.push([p.x, p.y]);
      paint();
    } else if (drag.current) {
      const d = drag.current,
        f = (n: number, max: number) =>
          Math.max(0, Math.min(max, snap ? Math.round(n / 10) * 10 : Math.round(n)));
      if (viewportCamera && d.plane && d.position !== undefined) {
        const point = stagePlane(p, viewportCamera, d.plane, d.position);
        if (point) setPreview({ id: d.id, x: f(point.x + d.dx, WIDTH),
          y: d.plane === "y" ? d.position : f(point.y + d.dy, HEIGHT),
          z: d.plane === "z" ? d.position : f(point.z + (d.dz ?? 0), DEPTH) });
        return;
      }
      const location = scene.volume ? spatialDelta(p.x, p.y) : p;
      setPreview({ id: d.id, x: f(location.x + d.dx, WIDTH), y: f(location.y + d.dy, HEIGHT) });
    }
  }
  function up(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = canvasPoint(e.currentTarget, e.clientX, e.clientY),
      start = pointer.current;
    if (drawing && frame?.ink) {
      const points = inkGesture.current.finish(e.pointerId, p);
      const board = project.scenes.find((item) => item.id === frame.scene)?.inkBoard;
      if (points.some((point) => point.y > (board?.ceiling ?? HEIGHT))) onMessage("Draw above the dotted line.");
      else if (inkLength(points) >= 16) enqueue({ kind: "draw", points });
      paint();
      return;
    }
    pointer.current = null;
    if (frame) {
      if (pinch.current.up(e.pointerId)) return;
      enqueue({ kind: "release", ...p });
      if (start && Math.hypot(start.x - p.x, start.y - p.y) < 8) enqueue({ kind: "tap", ...p });
      return;
    }
    touches.current.delete(e.pointerId);
    if (navigation.current) {
      if (!touches.current.size) navigation.current = undefined;
      return;
    }
    const transform = gizmo.current;
    const changed = transform && start && Math.hypot(p.x - start.x, p.y - start.y) > 1 ?
      { id: transform.object.id, ...transformGizmo(transform, p, snap) } : preview;
    if (changed && (drag.current || transform)) {
      const preview = changed;
      const old = scene.objects.find((o) => o.id === preview.id)!;
      const dx = (preview.x ?? old.x) - old.x,
        dy = (preview.y ?? old.y) - old.y,
        dz = preview.z === undefined ? 0 : preview.z - (old.z ?? 110);
      updateScene({
        objects: scene.objects.map((o) =>
          o.id === preview.id
            ? { ...o, ...preview }
            : o.group === preview.id
              ? {
                  ...o,
                  x: Math.max(0, Math.min(WIDTH, o.x + dx)),
                  y: Math.max(0, Math.min(HEIGHT, o.y + dy)),
                  z: dz ? Math.max(0, Math.min(DEPTH, (o.z ?? 110) + dz)) : o.z,
                }
              : o
        ),
      });
    }
    gizmo.current = undefined;
    drag.current = null;
    setPreview(null);
    if (points.current.length > 1 && project.assets.length < 16 && scene.objects.length < 48) {
      const ps = points.current,
        minX = Math.min(...ps.map((v) => v[0])),
        maxX = Math.max(...ps.map((v) => v[0])),
        minY = Math.min(...ps.map((v) => v[1])),
        maxY = Math.max(...ps.map((v) => v[1])),
        w = Math.max(8, maxX - minX),
        h = Math.max(8, maxY - minY),
        id = freshId("drawing");
      const o = {
        ...newObject(freshId("object"), "path"),
        name: "Drawing",
        asset: id,
        x: Math.round((minX + maxX) / 2),
        y: Math.round((minY + maxY) / 2),
        width: w,
        height: h,
        fill: "sun" as const,
        layer: Math.min(63, scene.objects.length + 1),
      };
      updateScene({ objects: [...scene.objects, o] }, [
        ...project.assets,
        {
          id,
          name: "Drawing",
          kind: "path",
          closed: tool === "polygon",
          points: ps.map(([x, y]) => [
            Math.round(((x - minX) * WIDTH) / w),
            Math.round(((y - minY) * HEIGHT) / h),
          ]),
        },
      ]);
      select(o.id);
    }
    points.current = [];
    paint();
  }
  async function addImage(file: File) {
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size > 110000 ||
      project.assets.length >= 16 ||
      scene.objects.length >= 48
    ) {
      onMessage("Choose a PNG or JPEG under 110 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result),
        image = new Image();
      image.onload = () => {
        if (image.naturalWidth > 1024 || image.naturalHeight > 1024) {
          onMessage("Artwork must fit within 1024 pixels.");
          return;
        }
        const id = freshId("asset"),
          o = {
            ...newObject(freshId("object"), "image"),
            name: file.name.slice(0, 40),
            asset: id,
            width: Math.max(4, Math.min(180, image.naturalWidth)),
            height: Math.min(
              HEIGHT,
              Math.max(
                4,
                Math.round(
                  (Math.min(180, image.naturalWidth) * image.naturalHeight) / image.naturalWidth
                )
              )
            ),
            layer: Math.min(63, scene.objects.length + 1),
          };
        updateScene({ objects: [...scene.objects, o] }, [
          ...project.assets,
          { kind: "image", id, name: o.name, data },
        ]);
        select(o.id);
      };
      image.onerror = () => onMessage("Invalid image.");
      image.src = data;
    };
    reader.readAsDataURL(file);
  }
  const view = frame && scrub !== null ? (run.current?.inspect(scrub) ?? frame) : frame;
  const playScene = frame ? project.scenes.find((item) => item.id === frame.scene) : scene;
  const jumpControl = hasJumpControl(playScene);
  const activeTool = tools[tool];
  const ActiveIcon = activeTool.icon;
  function renderTool(mode: Tool) {
    const { name, icon: Icon, shortcut } = tools[mode];
    const key = scene.camera ? shortcut : undefined;
    return (
      <button key={mode} className="studio-command-icon studio-icon" aria-label={name}
        title={key ? `${name} (${key})` : name} aria-pressed={tool === mode}
        onClick={() => { stop(); setTool(mode); canvas.current?.focus({ preventScroll: true }); }}>
        <Icon size={19} strokeWidth={1.65} aria-hidden="true" />
      </button>
    );
  }
  return (
    <section className="studio-canvas-shell">
      <div className="studio-viewport-heading">
        <h2>{frame ? "Playtest" : scene.volume ? "3D scene" : "2D scene"} <span className="font-mono text-xs text-tx2">{scene.volume ? "800 × 500 × 300" : "800 × 500"}</span></h2>
        {!frame && viewportCamera && <span aria-label="Viewport zoom" className="font-mono text-xs text-tx2">
          {Math.round(viewportCamera.zoom * 100)}%
        </span>}
        <button className="studio-command-icon studio-icon studio-play-button" aria-label="Playtest"
          title="Playtest" onClick={() => begin(true)}><Play size={17} aria-hidden="true" /></button>
        <button
          className="studio-command-icon studio-icon"
          aria-label="Toggle mobile preview"
          title="Toggle mobile preview"
          aria-pressed={phone}
          onClick={() => setPhone(!phone)}
        >
          <Smartphone size={17} aria-hidden="true" />
        </button>
        <label className="min-h-11 flex items-center gap-1 text-xs">
          <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
          Snap
        </label>
        {scene.camera && !frame && <StudioMenu label="View">
          <Select label="Editor view" value={editorView} items={[{ value: "player", label: "Player camera" }, ...stageCameras]}
            onChange={(value) => { setEditorView(value); setCamera(undefined); }} />
          <Select label="Drag plane" value={plane}
            items={[{ value: "floor", label: "Across floor (X / Z)" }, { value: "wall", label: "Along wall (X / Y)" }]}
            onChange={setPlane} />
        </StudioMenu>}
      </div>
      {toolDock && createPortal(
        <div role="group" aria-label="Scene tools" className="studio-rail-tools">
          <div role="group" aria-label="Drawing tools" className="studio-rail-group" data-tool-group="edit">
            {renderTool("select")}
            {scene.camera && (["move", "rotate", "scale"] as const).map(renderTool)}
            {!scene.volume && (["pencil", "line", "polygon"] as const).map(renderTool)}
            {renderTool("eraser")}
          </div>
          {scene.camera && <div role="group" aria-label="Camera tools" className="studio-rail-group" data-tool-group="camera">
            {(["orbit", "pan"] as const).map(renderTool)}
            {!frame && <>
              <button className="studio-command-icon studio-icon" aria-label="Zoom in" title="Zoom in" onClick={() => zoomCamera(1.2)}><ZoomIn size={19} aria-hidden="true" /></button>
              <button className="studio-command-icon studio-icon" aria-label="Zoom out" title="Zoom out" onClick={() => zoomCamera(1 / 1.2)}><ZoomOut size={19} aria-hidden="true" /></button>
              <button className="studio-command-icon studio-icon" aria-label="Frame selection" title="Frame selection (F)" disabled={!selected}
                onClick={frameSelected}><Focus size={19} aria-hidden="true" /></button>
              <button className="studio-command-icon studio-icon" aria-label="Reset camera view" title="Reset camera view"
                onClick={() => setCamera(undefined)}><LocateFixed size={19} aria-hidden="true" /></button>
            </>}
          </div>}
        </div>, toolDock)}
      {insertDock && createPortal(<StudioMenu label="Insert">
        <div role="group" aria-label="Import media">
          <span className="studio-menu-heading">Import media</span>
          {!scene.volume && <button disabled={scene.objects.length >= 48 || project.assets.length >= 16}
            onClick={() => upload.current?.click()}><ImageIcon size={15} aria-hidden="true" /> Image</button>}
          {scene.volume && <button onClick={() => backdropUpload.current?.click()}><ImageIcon size={15} aria-hidden="true" /> Image backdrop</button>}
          <button onClick={() => audioUpload.current?.click()}><Music2 size={15} aria-hidden="true" /> Audio</button>
          <button onClick={() => videoUpload.current?.click()}><Video size={15} aria-hidden="true" /> Video</button>
          {scene.camera && <button onClick={() => characterUpload.current?.click()}><PersonStanding size={16} aria-hidden="true" /> Animated character</button>}
        </div>
        <div role="group" aria-label="Add to canvas">
            <span className="studio-menu-heading">Scene objects</span>
            {scene.camera && stageMeshes.map((mesh) => <button key={mesh}
              disabled={scene.objects.length >= 48} onClick={() => addObject("rectangle", undefined, mesh)}>
              <StudioObjectIcon shape="rectangle" mesh={mesh} /> <span className="capitalize">{mesh}</span>
            </button>)}
            {(scene.camera ? ["text"] as const : scene.volume ? ["rectangle", "text"] as const : ["rectangle", "ellipse", "triangle", "star", "line", "text", "button"] as const).map(
              (shape) => (
                <button
                  key={shape}
                  disabled={scene.objects.length >= 48}
                  onClick={() => addObject(shape)}
                >
                  <StudioObjectIcon shape={shape} /> <span className="capitalize">{shape}</span>
                </button>
              )
            )}
        </div>
      </StudioMenu>, insertDock)}
      <input
              hidden
              type="file"
              aria-label="Import image object"
              accept="image/png,image/jpeg"
              ref={upload}
              onChange={(e) => {
                if (e.target.files?.[0]) void addImage(e.target.files[0]);
                e.target.value = "";
              }}
      />
      {libraryDock && createPortal(<div className="studio-tool-stack">
      <div className="grid sm:grid-cols-2 gap-2">
        <TextField
          label="Scene instructions"
          value={scene.instructions}
          max={240}
          onChange={(instructions) => updateScene({ instructions })}
        />
        <NumberField label="Level number (0 for unnumbered)" value={scene.level ?? 0} min={0} max={8}
          onChange={(level) => updateScene({ level: level || undefined })} />
        {project.edition && (
          <TextField label="Memory clue (optional)" value={scene.flash ?? ""} max={80}
            onChange={(flash) => updateScene({ flash: flash || undefined })} />
        )}
        <Select
          label="Canvas paper"
          value={scene.background}
          items={inkTokens}
          onChange={(background) => updateScene({ background })}
        />
      </div>
      {scene.camera && <CharacterTools assets={project.assets} place={placeCharacter} onMessage={onMessage} upload={characterUpload} />}
      <SceneMedia project={project} scene={scene} change={updateScene} onMessage={onMessage}
        mediaInputs={{ image: backdropUpload, audio: audioUpload, video: videoUpload }} />
      <details className="border border-line rounded-control p-2">
        <summary className="min-h-11 cursor-pointer font-bold">
          Asset library · {project.assets.length}
        </summary>
        <div className="flex flex-wrap gap-2">
          {!scene.volume && project.assets.map((a) => (a.kind === "path" || a.kind === "image") && (
            <button
              key={a.id}
              className={button}
              disabled={scene.objects.length >= 48}
              onClick={() => addObject(a.kind, a.id)}
            >
              {a.name}
            </button>
          ))}
        </div>
      </details>
      <AssetWorkshop project={project} commit={commit} />
      </div>, libraryDock)}
      <div
        className={
          "studio-canvas-area " + (phone ? "studio-phone-preview" : "")
        }
      >
        <canvas
          ref={canvas}
          width={WIDTH}
          height={HEIGHT}
          className="studio-game-canvas touch-none select-none"
          data-tool={frame ? "play" : tool}
          data-editor-view={!frame && viewportCamera ? JSON.stringify(viewportCamera) : undefined}
          tabIndex={0}
          role="img"
          aria-label="Game canvas"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onContextMenu={(event) => { if (!frame && scene.camera) event.preventDefault(); }}
          onWheel={(event) => { if (!frame && scene.camera) zoomCamera(Math.exp(-event.deltaY * .001)); }}
          onPointerCancel={() => {
            inkGesture.current.cancel();
            if (drawing && frame?.ink) { paint(); return; }
            pointer.current = null;
            pinch.current.reset();
            drag.current = null;
            gizmo.current = undefined;
            navigation.current = undefined;
            touches.current.clear();
            points.current = [];
            setPreview(null);
            enqueue({ kind: "release", x: 0, y: 0 });
          }}
          onKeyDown={(e) => {
            if (!frame && viewportCamera) {
              const mode = ({ q: "select", w: "move", e: "rotate", r: "scale" } as Record<string, Tool>)[e.key.toLowerCase()];
              if (mode) { e.preventDefault(); setTool(mode); }
              if (e.key.toLowerCase() === "f") { e.preventDefault(); frameSelected(); }
              return;
            }
            const k = (
              {
                ArrowLeft: "left",
                ArrowRight: "right",
                ArrowUp: "up",
                ArrowDown: "down",
                w: "forward",
                s: "back",
                " ": jumpControl ? "jump" : "wait",
              } as Record<string, (typeof directions)[number]>
            )[e.key];
            if (frame && k && (k !== "jump" || !e.repeat)) {
              e.preventDefault();
              enqueue({ kind: k });
            }
          }}
        />
      </div>
      {frame?.ink && !frame.result && (
        <div className="flex flex-wrap items-center gap-2">
          <button className={button} aria-pressed={drawing} onClick={() => {
            inkGesture.current.cancel();
            setDrawing(!drawing);
          }}>{project.scenes.find((item) => item.id === frame.scene)?.inkBoard?.moving ? "Draw moving shapes" : "Draw ramps"}</button>
          <span className="text-sm">{frame.ink.remaining} ink left</span>
        </div>
      )}
      {!frame && <div className="studio-tool-readout" aria-label="Active tool">
        <ActiveIcon size={15} strokeWidth={1.65} aria-hidden="true" />
        <strong>{activeTool.name}</strong>
        <span>{activeTool.instruction}</span>
        {scene.camera && activeTool.shortcut && <kbd>{activeTool.shortcut}</kbd>}
      </div>}
      <div className="studio-playbar">
        <div className="studio-play-transport">
          <Select
            label="Playtest role"
            value={String(role)}
            items={
              project.mode === "duo"
                ? [
                    { value: "0", label: "Player one" },
                    { value: "1", label: "Player two" },
                  ]
                : [{ value: "0", label: "Solo" }]
            }
            onChange={(v) => {
              if (!project.live) stop();
              setRole(Number(v));
            }}
          />
          <Select
            label="Breakpoint"
            value={breakpoint}
            items={[
              { value: "", label: "None" },
              ...scene.rules.map((r) => ({ value: r.id, label: r.event + " · " + r.id })),
            ]}
            onChange={setBreakpoint}
          />
          <button className={button} onClick={() => begin(false)}>
            Start paused
          </button>
          <button className={button} aria-pressed={sound} onClick={() => void toggleSound()}>
            {sound ? "Sound on" : "Sound off"}
          </button>
          {frame && (
            <>
              <button
                className={button}
                disabled={!!frame.result}
                onClick={() => {
                  if (running) {
                    run.current?.pause();
                    setRunning(false);
                  } else {
                    run.current?.play();
                    setRunning(true);
                    setScrub(null);
                  }
                }}
              >
                {running ? "Pause" : "Run"}
              </button>
              <button
                className={button}
                disabled={running || !!frame.result}
                onClick={() => run.current?.step()}
              >
                Step tick
              </button>
              <button className={button} onClick={stop}>
                Edit scene
              </button>
            </>
          )}
        </div>
        {frame && (
          <>
            <div className="flex flex-wrap gap-2">
              {scene.rules.some((r) => r.event === "pinch") &&
                [-20, 20].map((delta) => (
                  <button
                    key={delta}
                    className={button}
                    onClick={() => enqueue({ kind: "pinch", x: WIDTH / 2, y: HEIGHT / 2, delta })}
                  >
                    {delta < 0 ? "Pinch in" : "Pinch out"}
                  </button>
                ))}
              {directions.filter((k) => k === "jump" ? jumpControl :
                k !== "forward" && k !== "back" || !!playScene?.volume).map((k) => (
                <button key={k} className={button} onClick={() => enqueue({ kind: k })}>
                  {k[0]!.toUpperCase() + k.slice(1)}
                </button>
              ))}
              {frame.objects
                .filter((o) => o.interactive && o.visible)
                .map((o) => (
                  <button
                    className={button}
                    key={o.id}
                    onClick={() => enqueue({ kind: "tap", ...sceneTap(o, project.scenes.find((item) => item.id === frame.scene)) })}
                  >
                    Tap {o.name}
                  </button>
                ))}
            </div>
            <p role="status" className="text-sm font-bold">
              {frame.result
                ? `${frame.result.win ? "Win" : "Finished"} · Score ${frame.result.score} · Stamp ${frame.result.outcome + 1}`
                : `Tick ${frame.tick} · ${frame.pending} queued`}
            </p>
            {frame.checkpoint && !frame.result && <button className={button} onClick={() => enqueue({ kind: "retry" })}>Restart checkpoint</button>}
            <button
              className={button}
              disabled={!frame.result?.win}
              onClick={() => {
                const proof = run.current?.proof();
                if (proof) onProof(proof);
              }}
            >
              Record winning proof
            </button>
            <details className="studio-debug">
              <summary className="min-h-11 flex items-center cursor-pointer">Replay and diagnostics</summary>
            <label className="block text-xs">
              Scrub replay
              <input
                className="block w-full min-h-11"
                type="range"
                min={0}
                max={frame.tick}
                value={scrub ?? frame.tick}
                onChange={(e) => {
                  run.current?.pause();
                  setRunning(false);
                  setScrub(Number(e.target.value));
                }}
              />
            </label>
            <div className="grid sm:grid-cols-2 gap-2">
              <div className="border border-line p-2 rounded-control">
                <strong>Debug state</strong>
                {Object.entries(view?.variables ?? {}).map(([id, v]) => (
                  <p key={id} className="text-xs">
                    {project.variables.find((x) => x.id === id)?.name ?? id}: {v}
                  </p>
                ))}
                {view?.objects.map((o) => (
                  <p key={o.id} className="text-xs text-tx2">
                    {o.name} · {o.x},{o.y}{o.z === undefined ? "" : `,${o.z}`} · {o.rotation}°
                    {view.poses?.[o.id] && ` · Clip ${view.poses[o.id]!.clip + 1}`}
                  </p>
                ))}
              </div>
              <div className="border border-line p-2 rounded-control max-h-48 overflow-auto">
                <strong>Event trace</strong>
                {view?.trace.map((t, i) => (
                  <p key={i} className="text-xs font-mono">
                    {t.tick} {t.rule} → {t.action}
                  </p>
                ))}
              </div>
            </div>
            </details>
          </>
        )}
        <button
          className={button}
          onClick={() => {
            const proof = project.live ? null : searchShortProof(project, role);
            if (proof) {
              onProof(proof);
              onMessage("Short winning replay found and recorded. Playtest it before publishing.");
            } else
              onMessage(
                "No short winning replay found within the search budget. Record a manual proof."
              );
          }}
        >
          Search short solutions
        </button>
        <p className="text-xs text-tx2">
          Winning proofs {proofs.length}/{project.mode === "duo" && !project.live ? 2 : 1}
        </p>
      </div>
    </section>
  );
}

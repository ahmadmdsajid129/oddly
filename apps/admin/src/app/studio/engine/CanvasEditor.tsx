"use client";
import React, { useEffect, useRef, useState } from "react";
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
  stageCameras,
  stageMeshes,
  stagePlane,
  type EngineProject,
  type EngineScene,
  type EngineObject,
  type EngineFrame,
  type EngineProof,
  type LiveInput,
} from "@oddly/shared/engine";
import {
  paintEngine,
  canvasPoint,
  playEngineSounds,
  PinchTracker,
} from "@oddly/shared/engine-render";
import { ArtworkProperties, AssetWorkshop } from "./AssetWorkshop";
import { SceneMedia } from "./SceneMedia";
import { CharacterTools } from "./CharacterTools";
import { button, panel, TextField, Select, NumberField, freshId } from "./LogicEditor";
const directions = ["left", "right", "up", "down", "forward", "back", "wait"] as const;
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
        <h2 className="font-bold">Inspector</h2>
        <p className="text-sm text-tx2">Select an object to edit appearance and physics.</p>
      </section>
    );
  const character = o.characterClip !== undefined ? p.assets.find((asset) => asset.id === o.asset) : undefined;
  return (
    <section className={panel}>
      <div className="flex justify-between items-center">
        <h2 className="font-bold text-mint">Inspector</h2>
        <button className={button + " admin-action-danger"} onClick={remove}>
          Delete
        </button>
      </div>
      {!s.volume && <ArtworkProperties object={o} change={change} />}
      <TextField
        label="Object name"
        value={o.name}
        max={40}
        onChange={(name) => change({ name })}
      />
      <TextField label="Object label" value={o.label} onChange={(label) => change({ label })} />
      {!s.volume && <Select label="Illustrated prop" value={o.prop ?? "none"}
        items={["none", ...illustratedProps] as const}
        onChange={(prop) => change({ prop: prop === "none" ? undefined : prop })} />}
      {s.camera && o.shape !== "text" && <div className="grid grid-cols-2 gap-2">
        {character?.kind === "character" ?
          <Select label="Animation clip" value={String(o.characterClip)} items={character.clips.map(({ name }, index) =>
            ({ value: String(index), label: name }))} onChange={(index) => change({ characterClip: Number(index) })} /> :
          <Select label="3D mesh" value={o.mesh ?? "box"} items={stageMeshes} onChange={(mesh) => change({ mesh })} />}
        <NumberField label="Turn around Y" value={o.yaw ?? 0} min={-360} max={360} onChange={(yaw) => change({ yaw })} />
      </div>}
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
        {nums.map((k) => (
          (s.volume && !s.camera && k === "rotation") ? null : <NumberField
            key={k}
            label={k}
            value={o[k]}
            min={ranges[k][0]}
            max={ranges[k][1]}
            onChange={(v) => change({ [k]: v })}
          />
        ))}
        {s.volume && <>
          <NumberField label="Depth position (Z)" value={o.z ?? 110} min={0} max={DEPTH} onChange={(z) => change({ z })} />
          <NumberField label="Object depth" value={o.depth ?? 48} min={4} max={DEPTH} onChange={(depth) => change({ depth })} />
          <NumberField label="Depth velocity" value={o.vz ?? 0} min={-100} max={100} onChange={(vz) => change({ vz })} />
        </>}
      </div>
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
              onChange={(e) => change({ [k]: e.target.checked })}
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
      <button className={button + " w-full"} onClick={duplicate}>
        Duplicate object
      </button>
    </section>
  );
}

type Tool = "select" | "pencil" | "line" | "polygon" | "eraser";
export function CanvasEditor({
  project,
  scene,
  selected,
  select,
  commit,
  proofs,
  onProof,
  onMessage,
}: {
  project: EngineProject;
  scene: EngineScene;
  selected?: string;
  select: (id?: string) => void;
  commit: (p: EngineProject) => void;
  proofs: EngineProof[];
  onProof: (p: EngineProof) => void;
  onMessage: (s: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    upload = useRef<HTMLInputElement>(null),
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
  const viewportCamera = scene.camera && (editorView === "player" ? scene.camera : editorView);
  const inkGesture = useRef(new InkGesture());
  const [preview, setPreview] = useState<{ id: string; x: number; y: number; z?: number } | null>(null),
    drag = useRef<{ id: string; dx: number; dy: number; dz?: number; plane?: "y" | "z"; position?: number } | null>(null),
    pointer = useRef<{ x: number; y: number } | null>(null),
    points = useRef<[number, number][]>([]),
    pinch = useRef(new PinchTracker());
  function stop() {
    run.current?.pause();
    pinch.current.reset();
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
            preview?.id === o.id ? { ...o, x: preview.x, y: preview.y, z: preview.z ?? o.z } : o
          ),
        };
    const previewProject = !frame && viewportCamera && viewportCamera !== scene.camera ?
      { ...project, scenes: project.scenes.map((item) => item.id === scene.id ? { ...item, camera: viewportCamera } : item) } : project;
    paintEngine(canvas.current, previewProject, data, {
      selected: frame ? undefined : selected,
      grid: !frame,
      onImage: paint,
      drawing: inkGesture.current.points,
    });
    const ctx = canvas.current.getContext("2d");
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
    if (preview && drag.current) {
      const old = scene.objects.find((o) => o.id === preview.id)!;
      const dx = preview.x - old.x,
        dy = preview.y - old.y,
        dz = preview.z === undefined ? 0 : preview.z - (old.z ?? 110);
      updateScene({
        objects: scene.objects.map((o) =>
          o.id === preview.id
            ? { ...o, x: preview.x, y: preview.y, z: preview.z ?? o.z }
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
  return (
    <section className={panel}>
      <div className="flex flex-wrap justify-between gap-3 items-center border-b border-line pb-3">
        <h2 className="font-bold text-base">{frame ? "Playtest" : "Canvas"} <span className="font-mono text-xs text-tx2">{scene.volume ? "800 × 500 × 300" : "800 × 500"}</span></h2>
        <button
          className={button}
          aria-label="Toggle mobile preview"
          aria-pressed={phone}
          onClick={() => setPhone(!phone)}
        >
          {phone ? "Desktop" : "Phone"}
        </button>
        <label className="min-h-11 flex items-center gap-1 text-xs">
          <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} />
          Snap
        </label>
      </div>
      <div role="group" aria-label="Drawing tools" className="flex flex-wrap gap-2 pb-1">
        {(scene.volume ? ["select", "eraser"] as const : ["select", "pencil", "line", "polygon", "eraser"] as const).map((t) => (
          <button
            key={t}
            className={button + " !px-2 capitalize"}
            aria-pressed={tool === t}
            onClick={() => {
              stop();
              setTool(t);
            }}
          >
            {t}
          </button>
        ))}
        {scene.camera && !frame && <>
          <Select label="Editor view" value={editorView} items={[{ value: "player", label: "Player camera" }, ...stageCameras]}
            onChange={setEditorView} />
          <Select label="Drag plane" value={plane}
          items={[{ value: "floor", label: "Across floor (X / Z)" }, { value: "wall", label: "Along wall (X / Y)" }]}
            onChange={setPlane} />
        </>}
      </div>
      <div
        className={
          "mx-auto border-2 border-tx rounded-control bg-bg overflow-hidden " +
          (phone ? "max-w-[360px]" : "w-full")
        }
      >
        <canvas
          ref={canvas}
          width={WIDTH}
          height={HEIGHT}
          className="w-full h-auto block touch-none select-none"
          tabIndex={0}
          role="img"
          aria-label="Game canvas"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => {
            inkGesture.current.cancel();
            if (drawing && frame?.ink) { paint(); return; }
            pointer.current = null;
            pinch.current.reset();
            drag.current = null;
            points.current = [];
            setPreview(null);
            enqueue({ kind: "release", x: 0, y: 0 });
          }}
          onKeyDown={(e) => {
            const k = (
              {
                ArrowLeft: "left",
                ArrowRight: "right",
                ArrowUp: "up",
                ArrowDown: "down",
                w: "forward",
                s: "back",
                " ": "wait",
              } as Record<string, (typeof directions)[number]>
            )[e.key];
            if (frame && k) {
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
      <div role="group" aria-label="Add to canvas" className="space-y-2 rounded-control border border-line-strong bg-bg p-3">
        <h3 className="text-sm font-bold">Add to canvas</h3>
        <div className="flex flex-wrap gap-2">
            {scene.camera && stageMeshes.map((mesh) => <button key={mesh} className={button}
              disabled={scene.objects.length >= 48} onClick={() => addObject("rectangle", undefined, mesh)}>+ {mesh}</button>)}
            {(scene.camera ? ["text"] as const : scene.volume ? ["rectangle", "text"] as const : ["rectangle", "ellipse", "triangle", "star", "line", "text", "button"] as const).map(
              (shape) => (
                <button
                  key={shape}
                  className={button + " !px-2"}
                  disabled={scene.objects.length >= 48}
                  onClick={() => addObject(shape)}
                >
                  + {shape}
                </button>
              )
            )}
            {!scene.volume && <button className={button} onClick={() => upload.current?.click()}>
              + image
            </button>}
            <input
              hidden
              type="file"
              accept="image/png,image/jpeg"
              ref={upload}
              onChange={(e) => {
                if (e.target.files?.[0]) void addImage(e.target.files[0]);
                e.target.value = "";
              }}
            />
        </div>
      </div>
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
      {scene.camera && <CharacterTools assets={project.assets} place={placeCharacter} onMessage={onMessage} />}
      <SceneMedia project={project} scene={scene} change={updateScene} onMessage={onMessage} />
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
      <div className="border-t border-line pt-3 space-y-2">
        <div className="flex flex-wrap items-end gap-2">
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
          <button className={button} onClick={() => begin(true)}>
            Playtest
          </button>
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
              {directions.filter((k) => k !== "forward" && k !== "back" || !!project.scenes.find((item) => item.id === frame.scene)?.volume).map((k) => (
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

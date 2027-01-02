import { DEPTH, HEIGHT, WIDTH, type EngineAsset, type EngineObject, type EngineScene } from "./schema";
import type { EnginePose } from "./runtime";

type Vec = { x: number; y: number; z: number };
type Point = Pick<Vec, "x" | "y">;
export type StageCamera = NonNullable<EngineScene["camera"]>;
export type StageView = { yaw: number; pitch: number; zoom: number; target: Vec };
export type StageProjection = StageCamera | StageView;
type Face = { points: number[]; shade: number };
type Geometry = { vertices: Vec[]; faces: Face[] };
const vec = (x: number, y: number, z: number): Vec => ({ x, y, z });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;
const scale = (v: Vec, n: number) => vec(v.x * n, v.y * n, v.z * n);
const add = (a: Vec, b: Vec) => vec(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a: Vec, b: Vec) => vec(a.x - b.x, a.y - b.y, a.z - b.z);
const focus = vec(WIDTH / 2, HEIGHT / 2, DEPTH / 2);
const distance = 1070;
const focal = 790;

function cameraAt(yaw: number, pitch: number, target = focus) {
  const right = vec(Math.cos(yaw), 0, -Math.sin(yaw));
  const down = vec(-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch));
  const forward = vec(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  return { right, down, forward, eye: sub(target, scale(forward, distance)) };
}
const angles = {
  front: [0, 0.49], left: [0.54, 0.49], right: [-0.54, 0.49], overhead: [0, 1.26],
} as const;
const views = {
  front: cameraAt(...angles.front), left: cameraAt(...angles.left),
  right: cameraAt(...angles.right), overhead: cameraAt(...angles.overhead),
};

export function createStageView(camera: StageCamera): StageView {
  const [yaw, pitch] = angles[camera];
  return { yaw, pitch, zoom: 1, target: focus };
}

function basis(camera: StageProjection) {
  return typeof camera === "string" ? views[camera] : cameraAt(camera.yaw, camera.pitch, camera.target);
}

export function panStageView(view: StageView, dx: number, dy: number): StageView {
  const camera = basis(view), units = distance / (focal * view.zoom);
  return { ...view, target: sub(view.target, add(scale(camera.right, dx * units), scale(camera.down, dy * units))) };
}

function projector(camera: StageProjection) {
  const view = basis(camera), zoom = focal * (typeof camera === "string" ? 1 : camera.zoom);
  return (point: Vec) => {
    const offset = sub(point, view.eye), depth = dot(offset, view.forward);
    const denominator = Math.max(35, depth);
    return { x: WIDTH * 0.5 + zoom * dot(offset, view.right) / denominator,
      y: HEIGHT * 0.5 + zoom * dot(offset, view.down) / denominator, depth };
  };
}

export function projectStage(point: Vec, camera: StageProjection) {
  return projector(camera)(point);
}

export function stagePlane(point: Point, camera: StageProjection, axis: keyof Vec, position: number) {
  const view = basis(camera), zoom = focal * (typeof camera === "string" ? 1 : camera.zoom);
  const ray = add(view.forward, add(scale(view.right, (point.x - WIDTH / 2) / zoom),
    scale(view.down, (point.y - HEIGHT / 2) / zoom)));
  if (Math.abs(ray[axis]) < 0.04) return null;
  const distance = (position - view.eye[axis]) / ray[axis];
  return distance > 0 ? add(view.eye, scale(ray, distance)) : null;
}

const face = (points: number[], shade: number): Face => ({ points, shade });
const box: Geometry = {
  vertices: [vec(-1, -1, -1), vec(1, -1, -1), vec(1, 1, -1), vec(-1, 1, -1),
    vec(-1, -1, 1), vec(1, -1, 1), vec(1, 1, 1), vec(-1, 1, 1)],
  faces: [face([0, 1, 2, 3], 0), face([5, 4, 7, 6], 0.16), face([4, 0, 3, 7], 0.2),
    face([1, 5, 6, 2], 0.15), face([4, 5, 1, 0], -0.36), face([3, 2, 6, 7], 0.22)],
};
const ramp: Geometry = {
  vertices: [vec(-1, 1, -1), vec(1, 1, -1), vec(-1, 1, 1), vec(1, 1, 1), vec(-1, -1, 1), vec(1, -1, 1)],
  faces: [face([0, 1, 5, 4], -0.28), face([4, 5, 3, 2], 0.12), face([4, 2, 0], 0.14),
    face([1, 3, 5], 0.2), face([2, 3, 1, 0], 0.18)],
};
const gem: Geometry = {
  vertices: [vec(0, -1, 0), vec(0, 1, 0), vec(0, 0, -1), vec(1, 0, 0), vec(0, 0, 1), vec(-1, 0, 0)],
  faces: [2, 3, 4, 5].flatMap((a, i) => {
    const b = 2 + (i + 1) % 4;
    return [face([0, a, b], -0.18 + i * 0.09), face([1, b, a], 0.08 + i * 0.06)];
  }),
};
const ring = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4);
const column: Geometry = {
  vertices: [-1, 1].flatMap((y) => ring.map((a) => vec(Math.cos(a), y, Math.sin(a)))),
  faces: [face(ring.map((_, i) => i).reverse(), -0.32), face(ring.map((_, i) => i + 8), 0.18),
    ...ring.map((_, a) => {
      const b = (a + 1) % 8;
      return face([a, b, b + 8, a + 8], 0.03 + a * 0.026);
    })],
};
function faceOrder(geometry: Geometry) {
  const center = scale(geometry.vertices.reduce(add), 1 / geometry.vertices.length);
  return { ...geometry, faces: geometry.faces.map(({ points, shade }) => {
    const a = geometry.vertices[points[0]!]!;
    const b = sub(geometry.vertices[points[1]!]!, a), c = sub(geometry.vertices[points[2]!]!, a);
    const normal = vec(b.y * c.z - b.z * c.y, b.z * c.x - b.x * c.z, b.x * c.y - b.y * c.x);
    return face(dot(normal, sub(a, center)) > 0 ? [...points].reverse() : points, shade);
  }) };
}
const layeredBox = faceOrder(box);
function makeFigure(parts: [number, number, number, number, number, number, number][]): Geometry {
  const vertices: Vec[] = [], faces: Face[] = [];
  for (const [x, y, z, w, h, d, shade] of parts) {
    const offset = vertices.length;
    vertices.push(...layeredBox.vertices.map((p) => vec(x + p.x * w, y + p.y * h, z + p.z * d)));
    faces.push(...layeredBox.faces.map((f) => face(f.points.map((p) => p + offset), f.shade + shade)));
  }
  return { vertices, faces };
}
const sphere: Geometry = {
  vertices: [vec(0, -1, 0), ...[-0.65, 0, 0.65].flatMap((y) =>
    ring.map((a) => vec(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)))), vec(0, 1, 0)],
  faces: ring.flatMap((_, index) => {
    const a = index + 1, b = (index + 1) % 8 + 1;
    const shade = 0.035 * index;
    return [face([0, a, b], shade - 0.3), face([a, a + 8, b + 8, b], shade - 0.15),
      face([a + 8, a + 16, b + 16, b + 8], shade), face([a + 16, 25, b + 16], shade + 0.11)];
  }),
};
const meshes = {
  box: layeredBox, ramp: faceOrder(ramp), gem: faceOrder(gem), column: faceOrder(column), sphere: faceOrder(sphere),
  character: makeFigure([[0, -.71, 0, .42, .29, .52, -.22], [0, -.12, 0, .45, .31, .37, 0],
    [-.67, -.15, 0, .19, .3, .24, .04], [.67, -.15, 0, .19, .3, .24, .04],
    [-.25, .56, 0, .18, .39, .23, .2], [.25, .56, 0, .18, .39, .23, .2]]),
  lantern: makeFigure([[0, 0, 0, .6, .62, .6, -.38], [0, -.75, 0, .74, .16, .74, .18],
    [0, .76, 0, .76, .15, .76, .18], [0, -.95, 0, .23, .05, .22, .24]]),
};

type Character = Extract<EngineAsset, { kind: "character" }>;
const characters = new WeakMap<Character, { faces: Face[]; poses: number[][][] }>();
function characterGeometry(asset: Character, index: number, tick: number, once: boolean): Geometry | undefined {
  const clip = asset.clips[index];
  if (!clip) return;
  let decoded = characters.get(asset);
  if (!decoded) {
    try {
      const bytes = atob(asset.triangles);
      const faces = Array.from({ length: bytes.length / 6 }, (_, i) =>
        face([0, 2, 4].map((offset) => bytes.charCodeAt(i * 6 + offset) + 256 * bytes.charCodeAt(i * 6 + offset + 1)), 0));
      decoded = { faces, poses: asset.clips.map((item) => item.poses.map((pose) =>
        Array.from(atob(pose), (value) => value.charCodeAt(0) / 127.5 - 1))) };
      characters.set(asset, decoded);
    } catch { return; }
  }
  const poses = decoded.poses[index]!;
  const sample = once ? Math.min(1, tick / clip.ticks) * (poses.length - 1) : (tick % clip.ticks) * poses.length / clip.ticks;
  const first = Math.floor(sample), mix = sample - first;
  const a = poses[first]!, b = poses[(first + 1) % poses.length]!;
  const coordinate = (i: number) => (a[i] ?? 0) * (1 - mix) + (b[i] ?? 0) * mix;
  return { faces: decoded.faces, vertices: Array.from({ length: asset.vertices }, (_, i) =>
    vec(coordinate(i * 3), coordinate(i * 3 + 1), coordinate(i * 3 + 2))) };
}

export function stageSurfaces(objects: EngineObject[], camera: StageProjection, editing = false,
  assets: readonly EngineAsset[] = [], tick = 0, poses?: Record<string, EnginePose>) {
  const project = projector(camera);
  return objects.flatMap((object) => {
    if ((!editing && !object.visible) || object.shape === "text") return [];
    const pose = poses?.[object.id], clip = pose?.clip ?? object.characterClip ?? object.animations?.idle;
    const model = clip === undefined ? undefined : assets.find((asset) => asset.id === object.asset);
    const geometry = (model?.kind === "character" && characterGeometry(model, clip!, pose?.tick ?? tick, pose?.once ?? false)) ||
      meshes[object.mesh ?? "box"];
    const size = object.scale / 200;
    const yaw = (object.yaw ?? 0) * Math.PI / 180, roll = object.rotation * Math.PI / 180;
    const cos = Math.cos(yaw), sin = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    const pitch = (object.pitch ?? 0) * Math.PI / 180, cp = Math.cos(pitch), sp = Math.sin(pitch);
    const vertices = geometry.vertices.map((vertex) => {
      const x = vertex.x * object.width * size, y = vertex.y * object.height * size;
      const z = vertex.z * (object.depth ?? 48) * size;
      const local = x * cr - y * sr;
      const vertical = x * sr + y * cr, pitched = vertical * sp + z * cp;
      return project(vec(object.x + local * cos + pitched * sin, object.y + vertical * cp - z * sp,
        (object.z ?? 110) - local * sin + pitched * cos));
    });
    return geometry.faces.flatMap(({ points, shade }) => {
      const polygon = points.map((index) => vertices[index]).filter((point) => point !== undefined);
      if (polygon.length < 3 || polygon.some((point) => point.depth < 35)) return [];
      const winding = polygon.reduce((sum, point, index) => {
        const next = polygon[(index + 1) % polygon.length]!;
        return sum + point.x * next.y - next.x * point.y;
      }, 0);
      if (winding <= 0) return [];
      return [{ object, shade, polygon, depth: polygon.reduce((sum, point) => sum + point.depth, 0) / polygon.length }];
    });
  }).sort((a, b) => b.depth - a.depth || a.object.layer - b.object.layer);
}

export function perspectiveTap(object: EngineObject, camera: StageCamera) {
  const surface = stageSurfaces([object], camera, true).at(-1);
  if (surface) return faceCenter(surface.polygon);
  const { x, y } = projectStage(vec(object.x, object.y, object.z ?? 110), camera);
  return { x: Math.round(x), y: Math.round(y) };
}

export function faceCenter(points: Point[]) {
  return {
    x: Math.round(points.reduce((sum, point) => sum + point.x, 0) / points.length),
    y: Math.round(points.reduce((sum, point) => sum + point.y, 0) / points.length),
  };
}

export function hitStage(objects: EngineObject[], point: Point, camera: StageProjection, editing: boolean) {
  const surface = stageSurfaces(objects, camera, editing).reverse().find(({ object, polygon }) =>
    (editing || object.interactive || object.solid) && polygon.every((a, index) => {
      const b = polygon[(index + 1) % polygon.length]!;
      return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) >= 0;
    }));
  return surface && (editing || surface.object.interactive) ? surface.object : undefined;
}

import type { EngineAsset } from "@oddly/shared/engine";

type Character = Extract<EngineAsset, { kind: "character" }>;

function embeddedGeometry(buffer: ArrayBuffer) {
  const header = new DataView(buffer);
  if (buffer.byteLength < 28 || header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== buffer.byteLength ||
      header.getUint32(16, true) !== 0x4e4f534a) throw Error("Choose an animated glTF 2.0 binary (.glb).");
  const jsonSize = header.getUint32(12, true), binOffset = 20 + jsonSize;
  if (jsonSize > 150_000 || binOffset + 8 > buffer.byteLength || header.getUint32(binOffset + 4, true) !== 0x004e4942)
    throw Error("The GLB must have an embedded geometry buffer.");
  const manifest = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonSize)));
  if (!Array.isArray(manifest.buffers) || manifest.buffers.length !== 1 || manifest.buffers[0]?.uri ||
      !Array.isArray(manifest.nodes) || manifest.nodes.length > 96 || !manifest.meshes?.length ||
      manifest.meshes.length > 24 || manifest.extensionsRequired?.length ||
      !Array.isArray(manifest.animations) || !manifest.animations.length)
    throw Error("Choose a self-contained, low-poly GLB with an animation and uncompressed geometry.");
  const active = new Set<number>(), seen = new Set<number>();
  function visit(index: number) {
    if (active.has(index) || !manifest.nodes[index]) throw Error("Invalid character hierarchy.");
    if (seen.has(index)) return;
    active.add(index);
    for (const child of manifest.nodes[index].children ?? []) visit(child);
    active.delete(index);
    seen.add(index);
  }
  manifest.nodes.forEach((_: unknown, index: number) => visit(index));
  // The software viewport uses Studio tints. Strip all image resources before decoding.
  delete manifest.images;
  delete manifest.textures;
  delete manifest.materials;
  delete manifest.samplers;
  const json = new TextEncoder().encode(JSON.stringify(manifest, (key, value) =>
    ["extensions", "extensionsUsed", "extras", "material"].includes(key) ? undefined : value));
  const padded = Math.ceil(json.length / 4) * 4;
  const binary = new Uint8Array(buffer, binOffset);
  const result = new Uint8Array(20 + padded + binary.length);
  result.set(new Uint8Array(buffer, 0, 20));
  new DataView(result.buffer).setUint32(8, result.length, true);
  new DataView(result.buffer).setUint32(12, padded, true);
  result.fill(32, 20, 20 + padded);
  result.set(json, 20);
  result.set(binary, 20 + padded);
  return result.buffer;
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes));
}

export async function importCharacter(file: File, id: string): Promise<Character> {
  if (file.size > 1_500_000) throw Error("Choose a GLB smaller than 1.5 MB.");
  const buffer = embeddedGeometry(await file.arrayBuffer());
  const [{ AnimationMixer, LoopOnce, Mesh, SkinnedMesh, Vector3 }, { GLTFLoader }] = await Promise.all([
    import("three"), import("three/addons/loaders/GLTFLoader.js"),
  ]);
  const { scene, animations } = await new GLTFLoader().parseAsync(buffer, "");
  try {
    const meshes: InstanceType<typeof Mesh>[] = [];
    scene.traverse((object) => { if (object instanceof Mesh) meshes.push(object); });
    let vertices = 0;
    const triangles: number[] = [];
    for (const mesh of meshes) {
      const count = mesh.geometry.getAttribute("position")?.count ?? 0;
      const index = mesh.geometry.index, length = index?.count ?? count;
      if (vertices + count > 1_400 || triangles.length + length > 4_500 || length % 3)
        throw Error("Use a character with at most 1,400 vertices and 1,500 triangles.");
      for (let i = 0; i < length; i += 3) {
        for (const j of [i, i + 2, i + 1]) {
          const vertex = index ? index.getX(j) : j;
          if (vertex < 0 || vertex >= count) throw Error("The GLB has an invalid triangle.");
          triangles.push(vertices + vertex);
        }
      }
      vertices += count;
    }
    if (vertices < 3 || !triangles.length) throw Error("No triangle meshes were found.");
    const mixer = new AnimationMixer(scene), position = new Vector3();
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    const samples = animations.filter((clip) => clip.duration > 0 && Number.isFinite(clip.duration)).slice(0, 4)
      .map((clip, index) => {
        const action = mixer.clipAction(clip).reset().setLoop(LoopOnce, 1).play();
        const ticks = Math.max(2, Math.min(200, Math.round(clip.duration * 20)));
        const count = Math.min(20, Math.max(4, Math.ceil(ticks / 2)));
        const poses = Array.from({ length: count }, (_, sample) => {
          mixer.setTime(sample * clip.duration / count);
          scene.updateMatrixWorld(true);
          const data = new Float32Array(vertices * 3);
          let offset = 0;
          for (const mesh of meshes) {
            if (mesh instanceof SkinnedMesh) mesh.skeleton.update();
            for (let vertex = 0; vertex < mesh.geometry.getAttribute("position").count; vertex++) {
              mesh.getVertexPosition(vertex, position).applyMatrix4(mesh.matrixWorld);
              for (const [axis, value] of [position.x, -position.y, -position.z].entries()) {
                if (!Number.isFinite(value)) throw Error("An animation pose contains invalid geometry.");
                min[axis] = Math.min(min[axis]!, value);
                max[axis] = Math.max(max[axis]!, value);
                data[offset++] = value;
              }
            }
          }
          return data;
        });
        action.stop();
        return { name: clip.name.trim().slice(0, 40) || `Clip ${index + 1}`, ticks, poses };
      });
    if (!samples.length) throw Error("No playable animation clips were found.");
    const indexBytes = Uint8Array.from(triangles.flatMap((vertex) => [vertex & 255, vertex >> 8]));
    return {
      id, name: file.name.replace(/\.glb$/i, "").slice(0, 40) || "Character", kind: "character", vertices,
      triangles: encode(indexBytes),
      clips: samples.map(({ poses, ...clip }) => ({ ...clip, poses: poses.map((pose) =>
        encode(Uint8Array.from(pose, (value, i) => {
          const axis = i % 3, range = max[axis]! - min[axis]!;
          return range > 0 ? Math.round((value - min[axis]!) * 255 / range) : 128;
        }))) })),
    };
  } finally {
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
  }
}

import { projectSchema, type EngineProject, type EngineRef, type EngineWritable } from "./schema";

/** Import a portable scene graph with isolated variables/assets/scenes and preserved internal links. */
export function appendComponent(base: EngineProject, component: EngineProject, namespace: string) {
  if (!/^[a-z][a-z0-9]{0,9}$/.test(namespace)) throw Error("Invalid component namespace.");
  const module = structuredClone(component);
  const names = (items: { id: string }[]) =>
    new Map(items.map((item, index) => [item.id, namespace + "_" + index]));
  const assets = names(module.assets),
    variables = names(module.variables),
    scenes = names(module.scenes);
  // Scene-local objects remain local. Cross-scene and project-wide references are remapped.
  const ref = (r: EngineRef | EngineWritable) => {
    if (r.kind === "variable") r.id = variables.get(r.id) ?? r.id;
  };
  for (const scene of module.scenes) {
    scene.id = scenes.get(scene.id)!;
    if (scene.backdrop) scene.backdrop = assets.get(scene.backdrop) ?? scene.backdrop;
    for (const object of scene.objects)
      if (object.asset) object.asset = assets.get(object.asset) ?? object.asset;
    for (const rule of scene.rules) {
      for (const condition of rule.conditions)
        if (condition.kind === "compare") {
          ref(condition.left);
          ref(condition.right);
        }
      for (const action of rule.actions) {
        if (action.kind === "set") {
          ref(action.target);
          ref(action.value.a);
          ref(action.value.b);
        }
        if (action.kind === "finish") {
          ref(action.score);
          ref(action.outcome);
        }
        if (action.kind === "scene") action.scene = scenes.get(action.scene) ?? action.scene;
        if (action.kind === "sound" && action.sound.startsWith("asset:")) {
          const clip = action.sound.slice(6);
          action.sound = "asset:" + (assets.get(clip) ?? clip);
        }
      }
    }
    for (const key of scene.timeline) ref(key.target);
  }
  for (const a of module.assets) a.id = assets.get(a.id)!;
  for (const v of module.variables) v.id = variables.get(v.id)!;
  const entry = scenes.get(module.entry)!;
  const document = projectSchema.parse({
    ...base,
    scenes: [...base.scenes, ...module.scenes],
    assets: [...base.assets, ...module.assets],
    variables: [...base.variables, ...module.variables],
  });
  if (
    new Set(document.scenes.map((s) => s.id)).size !== document.scenes.length ||
    new Set(document.assets.map((s) => s.id)).size !== document.assets.length ||
    new Set(document.variables.map((s) => s.id)).size !== document.variables.length
  )
    throw Error("Component namespace already exists.");
  return { document, entry };
}

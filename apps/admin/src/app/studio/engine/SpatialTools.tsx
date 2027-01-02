"use client";

import { useState } from "react";
import { expr, literal, newRule, property, type EngineAction, type EngineAsset, type EngineEvent, type EngineScene } from "@oddly/shared/engine";
import { button, freshId, NumberField, Select } from "./LogicEditor";

const directions = [
  ["left", "vx", -1], ["right", "vx", 1], ["up", "vy", -1], ["down", "vy", 1],
  ["forward", "vz", 1], ["back", "vz", -1],
] as const;

export function SpatialTools({ scene, scenes, assets, change }: {
  scene: EngineScene; scenes: EngineScene[]; assets: EngineAsset[]; change: (patch: Partial<EngineScene>) => void;
}) {
  const [actorId, setActor] = useState("");
  const [targetId, setTarget] = useState("");
  const [goal, setGoal] = useState("finish");
  const [pace, setPace] = useState(40);
  const [movement, setMovement] = useState("");
  const [overlap, setOverlap] = useState("");
  const [lit, setLit] = useState(false);
  const actor = scene.objects.find((item) => item.id === actorId);
  const target = scene.objects.find((item) => item.id === targetId);
  const objects = [{ value: "", label: "Choose an object" },
    ...scene.objects.map(({ id, name }) => ({ value: id, label: name }))];
  const rule = (event: EngineEvent, actions: EngineAction[]) => ({
    ...newRule(freshId("spatial"), event), actions,
  });
  const hasMovement = !!actor && scene.rules.some((item) => item.enabled &&
    directions.some(([event]) => item.event === event) &&
    item.actions.some((action) => action.kind === "set" && action.target.kind === "property" && action.target.id === actor.id));
  const canLink = !!actor && !!target && actor.id !== target.id && scene.rules.length < 64;
  const cues = [{ value: "", label: "Silent" }, "tap", "pop", "chime",
    ...assets.filter(({ kind }) => kind === "audio").map(({ id, name }) => ({ value: "asset:" + id, label: name }))];
  const sound = (cue: string): EngineAction[] => cues.some((item) => (typeof item === "string" ? item : item.value) === cue) && cue ?
    [{ kind: "sound", sound: cue }] : [];
  return (
    <section className="space-y-3 rounded-control border border-line p-3">
      <h3 className="font-bold">3D mechanics</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        <Select label="Mechanic actor" value={actor?.id ?? ""} items={objects} onChange={setActor} />
        <Select label="Mechanic target" value={target?.id ?? ""} items={objects} onChange={setTarget} />
        <NumberField label="Step distance" value={pace} min={10} max={90} onChange={setPace} />
        <Select label="When objects overlap" value={goal} onChange={setGoal}
          items={[{ value: "finish", label: "Win the game" }, { value: "retry", label: "Reset the checkpoint" },
            ...scenes.filter(({ id }) => id !== scene.id).map(({ id, name }) => ({ value: id, label: `Go to ${name}` }))]} />
        <Select label="Movement cue" value={movement} onChange={setMovement} items={cues} />
        <Select label="Overlap cue" value={overlap} onChange={setOverlap} items={cues} />
      </div>
      {scene.objects.some((object) => object.lamp) && <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={lit} onChange={(event) => setLit(event.target.checked)} />
        Target must be lit
      </label>}
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!actor || hasMovement || scene.rules.length > 57} onClick={() => {
          if (!actor) return;
          const controls = directions.map(([event, key, sign]) =>
            rule(event, [{ kind: "set", target: property(actor.id, key), value: expr(literal(sign * pace)) }, ...sound(movement)]));
          const brake = rule("tick", (["vx", "vy", "vz"] as const).map((key) =>
            ({ kind: "set", target: property(actor.id, key), value: expr(literal(0)) })));
          change({ objects: scene.objects.map((item) => item.id === actor.id ?
            { ...item, physics: true, gravity: 0, bounce: 0 } : item), rules: [...scene.rules, ...controls, brake] });
        }}>Add six-way movement</button>
        <button className={button} disabled={!canLink} onClick={() => {
          if (!actor || !target) return;
          const action: EngineAction = goal === "finish" ? { kind: "finish", win: true, score: literal(100), outcome: literal(0) } :
            goal === "retry" ? { kind: "retry" } : { kind: "scene", scene: goal };
          change({ checkpoint: goal === "retry" ? true : scene.checkpoint, rules: [...scene.rules, {
            ...rule("tick", [...sound(overlap), action]),
            conditions: [{ kind: "overlap", a: actor.id, b: target.id, expected: true },
              ...(lit ? [{ kind: "lit" as const, object: target.id, expected: true }] : [])],
          }] });
        }}>Link overlap</button>
        <button className={button} disabled={!canLink} onClick={() => {
          if (!actor || !target) return;
          const visibility = property(target.id, "visible");
          change({ objects: scene.objects.map((item) => item.id === actor.id ? { ...item, interactive: true } : item),
            rules: [...scene.rules, { ...rule("tap", [
              { kind: "set", target: visibility, value: expr(literal(1), "subtract", visibility) },
            ]), target: actor.id }] });
        }}>Link tap switch</button>
      </div>
      <p className="text-sm text-tx2">Movement creates keyboard and touch controls. A tap switch shows or hides its target, including solid barriers.</p>
    </section>
  );
}

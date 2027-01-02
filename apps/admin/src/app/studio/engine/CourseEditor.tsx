"use client";

import { useState } from "react";
import { bindMechanic, mechanicObjects, mechanicSchema, newRule, type EngineProject, type EngineScene } from "@oddly/shared/engine";
import { button, field, freshId, NumberField, Select, TextField } from "./LogicEditor";

const boardStyles = ["hall", "kitchen", "landing", "attic", "bedroom", "pantry"] as const;
export function CourseEditor({ project, scene, commit }: { project: EngineProject; scene: EngineScene; commit: (project: EngineProject) => void }) {
  const [target, setTarget] = useState("");
  const [destination, setDestination] = useState("");
  const [name, setName] = useState("");
  const [rules, setRules] = useState<string[]>([]);
  const [packId, setPackId] = useState("");
  const [bindings, setBindings] = useState<Record<string, string>>({});
  const [portable, setPortable] = useState("");
  const [transferMessage, setTransferMessage] = useState("");
  const objects = scene.objects.map((object) => ({ value: object.id, label: object.name }));
  const routes = scene.rules.flatMap((rule) => rule.actions.flatMap((effect) => effect.kind === "scene" ? [{ rule, to: effect.scene }] : []));
  const pack = project.mechanics?.find(({ id }) => id === packId);
  const slots = pack ? mechanicObjects(pack.rules) : [];
  const mapped = Object.fromEntries(slots.map((slot) => [slot, bindings[slot] ?? (objects.some(({ value }) => value === slot) ? slot : "")]));
  const difficulty = project.difficulty;
  const preset = difficulty?.presets.find(({ id }) => id === difficulty.selected);
  const editScene = (patch: Partial<EngineScene>) => commit({ ...project, scenes: project.scenes.map((entry) => entry.id === scene.id ? { ...entry, ...patch } : entry) });
  const editPreset = (patch: Partial<NonNullable<typeof preset>>) => {
    if (difficulty && preset) commit({ ...project, difficulty: { ...difficulty, presets: difficulty.presets.map((item) => item.id === preset.id ? { ...item, ...patch } : item) } });
  };
  return <div className="space-y-5">
    <section className="space-y-2 rounded-control border border-line p-3">
      <h3 className="font-bold">Level routes</h3>
      <Select label="Room scenery" value={scene.scenery ?? "none"} items={["none", ...boardStyles]}
        onChange={(value) => editScene({ scenery: value === "none" ? undefined : value })} />
      <label className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={!!scene.checkpoint}
        disabled={!!project.live} onChange={(event) => editScene({ checkpoint: event.target.checked })} /> Save checkpoint on entry</label>
      {routes.map(({ rule, to }, i) => <p key={`${rule.id}:${i}`} className="text-sm">{rule.event}{rule.target ? ` ${objects.find((o) => o.value === rule.target)?.label ?? rule.target}` : ""} → {project.scenes.find(({ id }) => id === to)?.name ?? to}{rule.conditions.length ? ` · ${rule.conditions.length} conditions` : ""}</p>)}
      <div className="grid gap-2 sm:grid-cols-2">
        <Select label="Branch trigger object" value={objects.some(({ value }) => value === target) ? target : ""}
          items={[{ value: "", label: "Choose object" }, ...objects]} onChange={setTarget} />
        <Select label="Branch destination" value={destination} items={[{ value: "", label: "Choose scene" }, ...project.scenes.filter((item) => item.id !== scene.id).map((item) => ({ value: item.id, label: item.name }))]} onChange={setDestination} />
      </div>
      <button className={button} disabled={!objects.some(({ value }) => value === target) || !project.scenes.some(({ id }) => id === destination && id !== scene.id) || scene.rules.length >= 64}
        onClick={() => editScene({ rules: [...scene.rules, { ...newRule(freshId("branch"), "tap"), target, actions: [{ kind: "scene", scene: destination }] }] })}>Add tap branch</button>
      <p className="text-sm text-tx2">Add conditions to a route in Logic. A retry reloads the checkpoint scene while the run clock keeps going.</p>
    </section>
    <section className="space-y-2 rounded-control border border-line p-3">
      <h3 className="font-bold">Reusable mechanics</h3>
      <TextField label="Mechanic name" value={name} max={45} onChange={setName} />
      <div className="flex flex-wrap gap-x-3">
        {scene.rules.map((rule) => <label className="inline-flex min-h-11 items-center gap-2 text-sm" key={rule.id}>
          <input type="checkbox" checked={rules.includes(rule.id)} disabled={!rules.includes(rule.id) && rules.length >= 12}
            onChange={(event) => setRules(event.target.checked ? [...rules, rule.id] : rules.filter((id) => id !== rule.id))} /> {rule.id}
        </label>)}
      </div>
      <button className={button} disabled={!name.trim() || !scene.rules.some(({ id }) => rules.includes(id)) || (project.mechanics?.length ?? 0) >= 12} onClick={() => {
        const id = freshId("part");
        commit({ ...project, mechanics: [...(project.mechanics ?? []), { id, name: name.trim(), rules: scene.rules.filter((rule) => rules.includes(rule.id)) }] });
        setPackId(id); setBindings({}); setName(""); setRules([]);
      }}>Save selected rules as mechanic</button>
      <Select label="Saved mechanic" value={packId} items={[{ value: "", label: "Choose mechanic" }, ...(project.mechanics ?? []).map((item) => ({ value: item.id, label: item.name }))]}
        onChange={(id) => { setPackId(id); setBindings({}); }} />
      {pack && <div className="grid gap-2 sm:grid-cols-2">
        {slots.map((slot) => <Select key={slot} label={`Bind ${slot}`} items={[{ value: "", label: "Choose object" }, ...objects]}
          value={mapped[slot]!} onChange={(value) => setBindings({ ...bindings, [slot]: value })} />)}
        <button className={button} disabled={Object.values(mapped).some((value) => !objects.some((item) => item.value === value)) || scene.rules.length + pack.rules.length > 64}
          onClick={() => editScene({ rules: [...scene.rules, ...bindMechanic(pack.rules, mapped, () => freshId("rule"))] })}>Insert mechanic into scene</button>
        <button className={button} onClick={() => { commit({ ...project, mechanics: project.mechanics?.filter((item) => item.id !== packId) }); setPackId(""); }}>Remove saved mechanic</button>
      </div>}
      <details>
        <summary className="min-h-11 cursor-pointer flex items-center font-semibold">Transfer between projects</summary>
        <label className="grid gap-1 text-sm">Mechanic data
          <textarea className={field + " min-h-24"} value={portable} maxLength={24000} onChange={(event) => setPortable(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2 mt-2">
          <button className={button} disabled={!pack} onClick={() => { setPortable(JSON.stringify(pack, null, 2)); setTransferMessage("Select and copy the mechanic data into the other project."); }}>Show export data</button>
          <button className={button} disabled={!portable.trim() || (project.mechanics?.length ?? 0) >= 12} onClick={() => {
            try {
              const parsed = mechanicSchema.parse(JSON.parse(portable));
              const id = freshId("part");
              commit({ ...project, mechanics: [...(project.mechanics ?? []), { ...parsed, id }] });
              setPackId(id); setBindings({}); setTransferMessage("Mechanic imported. Bind its objects before inserting it.");
            } catch { setTransferMessage("Paste a valid mechanic exported from Studio."); }
          }}>Import mechanic</button>
        </div>
        {transferMessage && <p role="status" className="text-sm">{transferMessage}</p>}
      </details>
    </section>
    <section className="space-y-2 rounded-control border border-line p-3">
      <h3 className="font-bold">Difficulty presets</h3>
      {!difficulty ? <button className={button} onClick={() => commit({ ...project, difficulty: { selected: "standard", presets: [
        { id: "steady", name: "Steady", delayPercent: 130, variables: {} }, { id: "standard", name: "Standard", delayPercent: 100, variables: {} }, { id: "sharp", name: "Sharp", delayPercent: 75, variables: {} },
      ] } })}>Add difficulty presets</button> : <>
        <Select label="Published and playtest difficulty" value={difficulty.selected} items={difficulty.presets.map(({ id, name: label }) => ({ value: id, label }))}
          onChange={(selected) => commit({ ...project, difficulty: { ...difficulty, selected } })} />
        {preset && <div className="grid gap-2 sm:grid-cols-2">
          <TextField label="Preset name" value={preset.name} max={35} onChange={(name) => editPreset({ name })} />
          <NumberField label="Rule delay (%)" min={25} max={200} value={preset.delayPercent} onChange={(delayPercent) => editPreset({ delayPercent })} />
          {project.variables.map(({ id, name: label, initial }) => <NumberField key={id} label={`Starting ${label}`} min={-100000} max={100000}
            value={preset.variables[id] ?? initial} onChange={(amount) => editPreset({ variables: { ...preset.variables, [id]: amount } })} />)}
        </div>}
        <button className={button} onClick={() => commit({ ...project, difficulty: undefined })}>Remove difficulty presets</button>
      </>}
      <p className="text-sm text-tx2">Published attempts use the same preset. Solo practice can try the other presets.</p>
    </section>
  </div>;
}

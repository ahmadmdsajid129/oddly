"use client";
import React from "react";
import {
  eventKinds,
  operators,
  mathOperators,
  inkTokens,
  numericProperties,
  literal,
  property,
  variable,
  input,
  expr,
  newRule,
  type EngineAction,
  type EngineCondition,
  type EngineProject,
  type EngineRef,
  type EngineRule,
  type EngineScene,
  type EngineWritable,
} from "@oddly/shared/engine";
export const field =
  "w-full min-w-0 min-h-11 rounded-control border border-line-strong bg-s2 px-2 text-sm text-tx";
export const button =
  "admin-action px-3 inline-flex items-center justify-center gap-2 text-sm font-bold hover:bg-s3";
export const panel = "admin-sheet min-w-0 p-3 sm:p-4 space-y-3";
export const freshId = (prefix: string) =>
  prefix + crypto.randomUUID().replace(/-/g, "").slice(0, 10);
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="min-w-0 grid gap-1 text-xs text-tx2">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Select<T extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: T;
  items: readonly (T | { value: T; label: string })[];
  onChange: (v: T) => void;
}) {
  return (
    <Field label={label}>
      <select
        aria-label={label}
        className={field}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {items.map((item) =>
          typeof item === "string" ? (
            <option key={item} value={item}>
              {item}
            </option>
          ) : (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          )
        )}
      </select>
    </Field>
  );
}
export function NumberField({
  label,
  value,
  onChange,
  min = -100000,
  max = 100000,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        aria-label={label}
        className={field}
        value={value}
        min={min}
        max={max}
        onChange={(e) =>
          onChange(Math.max(min, Math.min(max, Math.trunc(Number(e.target.value) || 0))))
        }
      />
    </Field>
  );
}
export function TextField({
  label,
  value,
  onChange,
  max = 100,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max?: number;
}) {
  return (
    <Field label={label}>
      <input
        aria-label={label}
        value={value}
        maxLength={max}
        className={field}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}
const refKey = (r: EngineRef | EngineWritable) =>
  r.kind === "number"
    ? "number"
    : r.kind === "variable"
      ? `v:${r.id}`
      : r.kind === "property"
        ? `p:${r.id}:${r.property}`
        : `i:${r.field}`;
function choices(p: EngineProject, s: EngineScene, write: boolean) {
  const refs: { label: string; ref: EngineRef | EngineWritable }[] = [
    ...p.variables.map((v) => ({ label: `Variable · ${v.name}`, ref: variable(v.id) })),
    ...s.objects.flatMap((o) =>
      numericProperties.map((k) => ({ label: `${o.name} · ${k}`, ref: property(o.id, k) }))
    ),
  ];
  if (!write)
    refs.unshift(
      { label: "Number", ref: literal(0) },
      ...(
        [
          "x",
          "y",
          "tick",
          "sceneTick",
          "role",
          "targetX",
          "targetY",
          "dx",
          "dy",
          "heldTicks",
        ] as const
      ).map((k) => ({
        label: `Input · ${k}`,
        ref: input(k),
      }))
    );
  return refs;
}
export function RefPicker({
  label,
  value,
  project,
  scene,
  set,
  write = false,
}: {
  label: string;
  value: EngineRef | EngineWritable;
  project: EngineProject;
  scene: EngineScene;
  set: (r: EngineRef) => void;
  write?: boolean;
}) {
  const options = choices(project, scene, write),
    key = refKey(value);
  return (
    <div className="min-w-0 space-y-1">
      <Select
        label={label}
        value={key}
        items={[
          ...(!options.some((o) => refKey(o.ref) === key)
            ? [{ value: key, label: "Missing reference" }]
            : []),
          ...options.map((o) => ({ value: refKey(o.ref), label: o.label })),
        ]}
        onChange={(v) => {
          const item = options.find((o) => refKey(o.ref) === v);
          if (item) set(item.ref as EngineRef);
        }}
      />
      {value.kind === "number" && !write && (
        <NumberField
          label={`${label} value`}
          value={value.value}
          onChange={(n) => set(literal(n))}
        />
      )}
    </div>
  );
}
const changeAt = <T,>(items: T[], i: number, item: T) => items.map((v, n) => (i === n ? item : v));
const removeAt = <T,>(items: T[], i: number) => items.filter((_, n) => n !== i);
const typeLabels = {
  set: "Set value",
  scene: "Go to scene",
  checkpoint: "Save this scene as checkpoint",
  retry: "Return to checkpoint",
  finish: "Finish game",
  sound: "Play sound",
  caption: "Change object caption",
  ink: "Change object colour",
  mark: "Record a replay moment",
};
function firstTarget(p: EngineProject, s: EngineScene): EngineWritable {
  return p.variables[0]
    ? variable(p.variables[0].id)
    : property(s.objects[0]?.id ?? "missing", "x");
}
function makeAction(kind: EngineAction["kind"], p: EngineProject, s: EngineScene): EngineAction {
  switch (kind) {
    case "set":
      return { kind, target: firstTarget(p, s), value: expr(literal(0)) };
    case "scene":
      return { kind, scene: p.scenes.find((x) => x.id !== s.id)?.id ?? s.id };
    case "checkpoint":
    case "retry":
      return { kind };
    case "sound":
      return { kind, sound: "chime" };
    case "caption":
      return { kind, object: s.objects[0]?.id ?? "missing", text: "" };
    case "ink":
      return { kind, object: s.objects[0]?.id ?? "missing", fill: "mint" };
    case "mark":
      return { kind, key: "moment", label: "Found a new route" };
    case "finish":
      return { kind, win: true, score: literal(100), outcome: literal(0) };
  }
}
function ActionEditor({
  a,
  p,
  s,
  set,
  remove,
}: {
  a: EngineAction;
  p: EngineProject;
  s: EngineScene;
  set: (a: EngineAction) => void;
  remove: () => void;
}) {
  const ref = (label: string, value: EngineRef, change: (r: EngineRef) => void) => (
    <RefPicker label={label} value={value} project={p} scene={s} set={change} />
  );
  return (
    <div className="border border-line rounded-control p-2 space-y-2 bg-s2/40">
      <div className="flex gap-2 items-end">
        <div className="flex-1 min-w-0">
          <Select
            label="Action"
            value={a.kind}
            items={Object.entries(typeLabels).map(([value, label]) => ({
              value: value as EngineAction["kind"],
              label,
            }))}
            onChange={(k) => set(makeAction(k, p, s))}
          />
        </div>
        <button type="button" className={button} aria-label="Remove action" onClick={remove}>
          ×
        </button>
      </div>
      {a.kind === "set" && (
        <>
          <RefPicker
            label="Write to"
            value={a.target}
            project={p}
            scene={s}
            write
            set={(target) => set({ ...a, target: target as EngineWritable })}
          />
          <Select
            label="Formula"
            value={a.value.op}
            items={mathOperators}
            onChange={(op) => set({ ...a, value: { ...a.value, op } })}
          />
          <div className="grid sm:grid-cols-2 gap-2">
            {ref("Value A", a.value.a, (v) => set({ ...a, value: { ...a.value, a: v } }))}
            {a.value.op !== "value" &&
              ref("Value B", a.value.b, (v) => set({ ...a, value: { ...a.value, b: v } }))}
          </div>
          {a.value.op === "reflect" && <p className="text-xs text-tx2">Reflection = B − A.</p>}
        </>
      )}
      {a.kind === "finish" && (
        <>
          <Select
            label="Result"
            value={a.win ? "win" : "loss"}
            items={["win", "loss"]}
            onChange={(v) => set({ ...a, win: v === "win" })}
          />
          <div className="grid sm:grid-cols-2 gap-2">
            {ref("Accuracy score (0–100)", a.score, (v) => set({ ...a, score: v }))}
            {ref("Outcome stamp (0–4)", a.outcome, (v) => set({ ...a, outcome: v }))}
          </div>
        </>
      )}
      {a.kind === "scene" && (
        <Select
          label="Destination"
          value={a.scene}
          items={p.scenes.map((v) => ({ value: v.id, label: v.name }))}
          onChange={(scene) => set({ ...a, scene })}
        />
      )}
      {(a.kind === "caption" || a.kind === "ink") && (
        <Select label="Reaction object" value={a.object}
          items={s.objects.map((o) => ({ value: o.id, label: o.name }))}
          onChange={(object) => set({ ...a, object })} />
      )}
      {a.kind === "caption" && <TextField label="New caption" value={a.text} onChange={(text) => set({ ...a, text })} />}
      {a.kind === "ink" && <Select label="New colour" value={a.fill} items={inkTokens} onChange={(fill) => set({ ...a, fill })} />}
      {a.kind === "mark" && (
        <div className="grid gap-2 sm:grid-cols-2">
          <TextField label="Moment key" value={a.key} max={40}
            onChange={(key) => set({ ...a, key: key.toLowerCase().replace(/[^a-z0-9_-]/g, "") })} />
          <TextField label="Replay label" value={a.label} max={80} onChange={(label) => set({ ...a, label })} />
          <p className="text-xs text-tx2 sm:col-span-2">Only the first moment with this key is saved in this scene.</p>
        </div>
      )}
      {a.kind === "sound" && (
        <Select
          label="Sound cue"
          value={a.sound}
          items={["chime", "tap", "pop", ...p.assets.filter((asset) => asset.kind === "audio")
            .map(({ id, name }) => ({ value: "asset:" + id, label: name }))]}
          onChange={(sound) => set({ ...a, sound })}
        />
      )}
    </div>
  );
}
function makeCondition(kind: EngineCondition["kind"], s: EngineScene): EngineCondition {
  if (kind === "inkOverlap" || kind === "lit") return { kind, object: s.objects[0]?.id ?? "missing", expected: true };
  return kind === "compare"
    ? { kind, left: input("role"), op: "eq", right: literal(0) }
    : { kind, a: s.objects[0]?.id ?? "missing", b: s.objects[1]?.id ?? "missing", expected: true };
}
function ConditionEditor({
  c,
  p,
  s,
  set,
  remove,
}: {
  c: EngineCondition;
  p: EngineProject;
  s: EngineScene;
  set: (c: EngineCondition) => void;
  remove: () => void;
}) {
  const options = s.objects.map((o) => ({ value: o.id, label: o.name }));
  const conditions: { value: EngineCondition["kind"]; label: string }[] = [
    { value: "compare", label: "Compare" }, { value: "overlap", label: "Overlap" },
    { value: "contact", label: "Contact" }, { value: "inside", label: "Inside" },
  ];
  if (s.inkBoard?.moving || c.kind === "inkOverlap") conditions.push({ value: "inkOverlap", label: "Moving ink overlaps object" });
  if (s.objects.some((o) => o.lamp) || c.kind === "lit") conditions.push({ value: "lit", label: "Within lamp range" });
  return (
    <div className="border border-line rounded-control p-2 space-y-2">
      <div className="flex gap-2 items-end">
        <div className="flex-1">
          <Select
            label="Condition"
            value={c.kind}
            items={conditions}
            onChange={(k) => set(makeCondition(k, s))}
          />
        </div>
        <button type="button" className={button} aria-label="Remove condition" onClick={remove}>
          ×
        </button>
      </div>
      {c.kind === "compare" ? (
        <div className="grid sm:grid-cols-[1fr_90px_1fr] gap-2">
          <RefPicker
            label="Left value"
            value={c.left}
            project={p}
            scene={s}
            set={(left) => set({ ...c, left })}
          />
          <Select
            label="Comparison"
            value={c.op}
            items={operators}
            onChange={(op) => set({ ...c, op })}
          />
          <RefPicker
            label="Right value"
            value={c.right}
            project={p}
            scene={s}
            set={(right) => set({ ...c, right })}
          />
        </div>
      ) : (
        <div className="grid sm:grid-cols-3 gap-2">
          {c.kind === "inkOverlap" || c.kind === "lit" ? (
            <Select label="Target object" value={c.object} items={options} onChange={(object) => set({ ...c, object })} />
          ) : <>
            <Select label="Object A" value={c.a} items={options} onChange={(a) => set({ ...c, a })} />
            <Select label="Object B" value={c.b} items={options} onChange={(b) => set({ ...c, b })} />
          </>}
          <Select
            label="Expected"
            value={c.expected ? "yes" : "no"}
            items={["yes", "no"]}
            onChange={(v) => set({ ...c, expected: v === "yes" })}
          />
        </div>
      )}
    </div>
  );
}
export function LogicEditor({
  project: p,
  scene: s,
  update,
  focus,
}: {
  project: EngineProject;
  scene: EngineScene;
  update: (rules: EngineRule[]) => void;
  focus?: string;
}) {
  const [open, setOpen] = React.useState<string | null>(null);
  const active = s.rules.find((r) => r.id === open);
  const selected = active ?? s.rules[0];
  function change(r: EngineRule) {
    update(s.rules.map((x) => (x.id === r.id ? r : x)));
  }
  function reorder(i: number, delta: number) {
    const rows = [...s.rules],
      n = i + delta;
    if (n < 0 || n >= rows.length) return;
    [rows[i], rows[n]] = [rows[n]!, rows[i]!];
    update(rows);
  }
  return (
    <div className="grid lg:grid-cols-[230px_minmax(0,1fr)] gap-3">
      <div className="space-y-2">
        <button
          className={button + " w-full !bg-violet text-tx"}
          disabled={s.rules.length >= 64}
          onClick={() => {
            const r = newRule(freshId("rule"));
            update([...s.rules, r]);
            setOpen(r.id);
          }}
        >
          + Add rule
        </button>
        {s.rules.map((r, i) => (
          <div key={r.id} className="flex gap-1">
            <button
              className={
                button +
                " flex-1 min-w-0 justify-start " +
                (selected?.id === r.id ? "!border-mint" : "")
              }
              onClick={() => setOpen(r.id)}
            >
              <span className="text-mint">{i + 1}.</span>
              <span className="truncate">
                {r.event}
                {r.target ? ` · ${s.objects.find((o) => o.id === r.target)?.name ?? r.target}` : ""}
              </span>
              {!r.enabled && <span className="text-tx2">off</span>}
            </button>
            <button
              className={button + " !px-2"}
              aria-label={`Move rule ${i + 1} up`}
              disabled={!i}
              onClick={() => reorder(i, -1)}
            >
              ↑
            </button>
          </div>
        ))}
      </div>
      {selected ? (
        <div className="space-y-3" key={selected.id}>
          <div className="flex justify-between items-center gap-2 flex-wrap">
            <strong>
              Rule {s.rules.indexOf(selected) + 1} {focus === selected.id && "· breakpoint"}
            </strong>
            <button
              className={button}
              onClick={() => update(s.rules.filter((r) => r.id !== selected.id))}
            >
              Delete rule
            </button>
          </div>
          <div className="grid gap-3 xl:grid-cols-3 items-start">
            <section className={panel}>
              <h3 className="text-mint font-bold">WHEN</h3>
              <Select
                label="Event"
                value={selected.event}
                items={eventKinds}
                onChange={(event) => change({ ...selected, event, target: undefined })}
              />
              {["tap", "press", "drag", "release", "hold", "swipe", "pinch"].includes(
                selected.event
              ) && (
                <Select
                  label="Event object"
                  value={selected.target ?? ""}
                  items={[
                    { value: "", label: "Any object / canvas" },
                    ...s.objects.map((o) => ({ value: o.id, label: o.name })),
                  ]}
                  onChange={(target) => change({ ...selected, target: target || undefined })}
                />
              )}
              <label className="flex min-h-11 items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.enabled}
                  onChange={(e) => change({ ...selected, enabled: e.target.checked })}
                />{" "}
                Enabled
              </label>
              <NumberField
                label="Delay ticks (50ms each)"
                value={selected.delay}
                min={0}
                max={100}
                onChange={(delay) => change({ ...selected, delay })}
              />
              <NumberField
                label="Repeat actions"
                value={selected.repeat}
                min={1}
                max={8}
                onChange={(repeat) => change({ ...selected, repeat })}
              />
            </section>
            <section className={panel}>
              <h3 className="text-sun font-bold">IF · all conditions</h3>
              {!selected.conditions.length && <p className="text-sm text-tx2">Always</p>}
              {selected.conditions.map((c, i) => (
                <ConditionEditor
                  key={i}
                  c={c}
                  p={p}
                  s={s}
                  set={(v) =>
                    change({ ...selected, conditions: changeAt(selected.conditions, i, v) })
                  }
                  remove={() =>
                    change({ ...selected, conditions: removeAt(selected.conditions, i) })
                  }
                />
              ))}
              <button
                className={button + " w-full"}
                disabled={selected.conditions.length >= 6}
                onClick={() =>
                  change({
                    ...selected,
                    conditions: [...selected.conditions, makeCondition("compare", s)],
                  })
                }
              >
                + Condition
              </button>
            </section>
            <section className={panel}>
              <h3 className="text-lilac font-bold">DO · in order</h3>
              {selected.actions.map((a, i) => (
                <ActionEditor
                  key={i}
                  a={a}
                  p={p}
                  s={s}
                  set={(v) => change({ ...selected, actions: changeAt(selected.actions, i, v) })}
                  remove={() => change({ ...selected, actions: removeAt(selected.actions, i) })}
                />
              ))}
              <button
                className={button + " w-full"}
                disabled={selected.actions.length >= 8}
                onClick={() =>
                  change({ ...selected, actions: [...selected.actions, makeAction("set", p, s)] })
                }
              >
                + Action
              </button>
            </section>
          </div>
        </div>
      ) : (
        <p className="p-5 text-tx2">Add a rule to give your scene behavior.</p>
      )}
    </div>
  );
}

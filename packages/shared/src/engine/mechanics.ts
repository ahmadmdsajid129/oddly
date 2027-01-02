 import type { EngineAction, EngineCondition, EngineRef, EngineRule } from "./schema";

function remapRules(rules: EngineRule[], id: (value: string) => string, newId: () => string) {
  const ref = <T extends EngineRef>(value: T): T => value.kind === "property" ? { ...value, id: id(value.id) } : value;
  function condition(value: EngineCondition): EngineCondition {
    if (value.kind === "compare") return { ...value, left: ref(value.left), right: ref(value.right) };
    if (value.kind === "inkOverlap" || value.kind === "lit") return { ...value, object: id(value.object) };
    return { ...value, a: id(value.a), b: id(value.b) };
  }
  function action(value: EngineAction): EngineAction {
    if (value.kind === "set") return { ...value, target: ref(value.target), value: { ...value.value, a: ref(value.value.a), b: ref(value.value.b) } };
    if (value.kind === "finish") return { ...value, score: ref(value.score), outcome: ref(value.outcome) };
    if (value.kind === "caption" || value.kind === "ink") return { ...value, object: id(value.object) };
    return value;
  }
  return rules.map((rule) => ({ ...rule, id: newId(), target: rule.target ? id(rule.target) : undefined,
    conditions: rule.conditions.map(condition), actions: rule.actions.map(action) }));
}

export function bindMechanic(rules: EngineRule[], bindings: Record<string, string>, newId: () => string) {
  return remapRules(rules, (value) => bindings[value] ?? value, newId);
}

export function mechanicObjects(rules: EngineRule[]) {
  const found = new Set<string>();
  remapRules(rules, (key) => { found.add(key); return key; }, () => "preview");
  return [...found].sort();
}

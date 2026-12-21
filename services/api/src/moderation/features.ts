export const FEATURE_COUNT = 16384;
export const LABELS = ["safe", "contact", "abuse"] as const;
export type ModerationLabel = (typeof LABELS)[number];
export type Example = { text: string; context: string[]; label: ModerationLabel; language: string };

function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Cf}\p{Cc}]/gu, "")
    .replace(/[аɑα]/gu, "a")
    .replace(/[еε]/gu, "e")
    .replace(/[оο]/gu, "o")
    .replace(/[іι]/gu, "i")
    .replace(/[сϲ]/gu, "c")
    .replace(/[рρ]/gu, "p")
    .replace(/[хχ]/gu, "x");
}

function words(text: string) {
  return normalize(text).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}

function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Sparse, bounded features. The target message and preceding conversation have distinct channels. */
export function features(text: string, context: readonly string[]) {
  const map = new Map<number, number>();
  const add = (key: string, weight = 1) => {
    const h = hash(key);
    const index = h % FEATURE_COUNT;
    const signed = (h & 0x80000000 ? -1 : 1) * weight;
    map.set(index, Math.max(-2, Math.min(2, (map.get(index) ?? 0) + signed)));
  };
  const target = words(text.slice(0, 80));
  if (!target.length) add("empty-or-emoji");
  for (let i = 0; i < target.length; i++) {
    const word = target[i]!;
    add("word:" + word);
    if (i > 0) add("bigram:" + target[i - 1] + " " + word);
    const chars = Array.from("^" + word + "$");
    for (const size of [2, 3, 4]) {
      for (let j = 0; j + size <= chars.length; j++)
        add("char:" + chars.slice(j, j + size).join(""), 0.5);
    }
  }
  const prior = words(
    context
      .slice(-3)
      .map((s) => s.slice(0, 80))
      .join(" ")
  ).slice(-20);
  // Explicit interactions distinguish a response to an earlier request from a standalone message.
  for (const earlier of new Set(prior)) {
    add("prior:" + earlier, 0.45);
    for (const current of new Set(target.slice(0, 10)))
      add("reply:" + earlier + "|" + current, 0.7);
  }
  const last = target.join(" ");
  if (/\p{N}/u.test(last)) add("has-number");
  if (target.length <= 4 && prior.length) add("short-reply");
  return [...map.entries()];
}

export function probabilities(logits: readonly number[]) {
  const maximum = Math.max(...logits);
  const exps = logits.map((x) => Math.exp(x - maximum));
  const total = exps.reduce((a, b) => a + b, 0);
  return exps.map((x) => x / total);
}

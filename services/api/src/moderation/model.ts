import { FEATURE_COUNT, features, LABELS, probabilities } from "./features.js";
import { MODEL } from "./model.generated.js";

const weights = Buffer.from(MODEL.weights, "base64");
const valid = weights.length === LABELS.length * FEATURE_COUNT * 2;
export const moderationModelInfo = {
  version: MODEL.version,
  threshold: MODEL.threshold,
  evaluation: MODEL.report,
};

export function classifyChat(text: string, context: readonly string[]) {
  if (!valid) throw Error("Moderation model artifact invalid");
  const x = features(text, context);
  const logits = LABELS.map((_, k) => {
    const score = x.reduce<number>(
      (sum, [i, value]) =>
        sum + (weights.readInt16LE((k * FEATURE_COUNT + i) * 2) / MODEL.scale) * value,
      MODEL.biases[k]!
    );
    return score / MODEL.temperature;
  });
  const p = probabilities(logits);
  const risk = 1 - p[0]!;
  return {
    version: MODEL.version,
    category: p[1]! >= p[2]! ? "contact" : "abuse",
    risk,
    review: risk >= MODEL.threshold,
  };
}

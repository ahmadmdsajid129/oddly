export type DpdpState = "received" | "verified" | "processing" | "completed" | "rejected";

const ALLOWED_TRANSITIONS: Record<DpdpState, readonly DpdpState[]> = {
  received: ["verified", "rejected"],
  verified: ["processing", "rejected"],
  processing: ["completed", "rejected"],
  completed: [],
  rejected: [],
};

export function canTransitionDpdpState(from: DpdpState, to: DpdpState): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function transitionDpdpState(from: DpdpState, to: DpdpState): DpdpState {
  if (!canTransitionDpdpState(from, to)) {
    throw new Error(`Invalid DPDP transition: ${from} -> ${to}`);
  }
  return to;
}


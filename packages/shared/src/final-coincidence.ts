export const FINAL_COINCIDENCE_KIND = "final_coincidence";
export const finalCoincidenceScope = (orbitId: string) => `final:${orbitId}`;

const prompts = [
  ["It's 2 AM and neither of you can sleep. What are you doing?", "Talking about life", "Watching something random"],
  ["You find a free afternoon. Where do you go?", "Somewhere familiar", "Somewhere new"],
  ["A song comes on that you both love. What happens?", "Sing along", "Listen in silence"],
  ["It starts raining on the way home. What do you do?", "Walk in the rain", "Find somewhere cozy"],
  ["You get one unexpected day off. What's your first move?", "Make a little plan", "Follow the mood"],
] as const;

export function coincidenceChoice(answer: number, guess: number) {
  return answer * 2 + guess;
}

function decode(choice: number | undefined) {
  return choice === undefined ? null : { answer: Math.floor(choice / 2), guess: choice % 2 };
}

export function finalCoincidence(seed: string, own?: number, peer?: number, assigned?: readonly [string,string,string]) {
  const index = Array.from(seed).reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % prompts.length;
  const [question, a, b] = assigned ?? prompts[index]!;
  const mine = decode(own), other = decode(peer);
  const complete = !!mine && !!other;
  const hits = complete ? Number(mine.guess === other.answer) + Number(other.guess === mine.answer) : null;
  return {
    question, options: [a, b], mine, peerSubmitted: !!other,
    theirs: complete ? other : null, complete, hits,
  };
}

export type FinalCoincidence = ReturnType<typeof finalCoincidence>;

/** One two-option prediction per completed Final Coincidence, with a 50% chance baseline. */
export function coincidenceSyncRound(own?: number, peer?: number) {
  const mine = decode(own), other = decode(peer);
  return mine && other ? { hit: mine.guess === other.answer, baseline_p: 0.5 } : null;
}

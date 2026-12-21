const stop = new Set(
  "a an the you your yours we our both and or of in on at to is are am be been being for it its what which do does did would could should will can with when if than then that this they them my me i how who as some one more most first".split(
    " "
  )
);
const synonyms: Record<string, string> = {
  films: "movie",
  film: "movie",
  movies: "movie",
  cinema: "movie",
  shows: "show",
  series: "show",
  tunes: "music",
  songs: "music",
  song: "music",
  playlists: "playlist",
  headphones: "headphone",
  pals: "friend",
  friends: "friend",
  buddy: "friend",
  bestie: "friend",
  mates: "friend",
  exhausted: "tired",
  drained: "tired",
  sleepy: "tired",
  fatigue: "tired",
  energy: "tired",
  texting: "message",
  texts: "message",
  messages: "message",
  text: "message",
  replies: "reply",
  reply: "reply",
  travelling: "travel",
  traveling: "travel",
  trips: "travel",
  trip: "travel",
  vacations: "holiday",
  vacation: "holiday",
  cooking: "cook",
  cooked: "cook",
  meals: "meal",
  snacks: "snack",
  chatting: "chat",
  chats: "chat",
  quiet: "calm",
  silent: "calm",
  silence: "calm",
  noisy: "noise",
  laughing: "laugh",
  laughter: "laugh",
  organising: "organize",
  organizing: "organize",
  planning: "plan",
  plans: "plan",
  spontaneous: "impulsive",
  indoors: "inside",
  outdoors: "outside",
  morning: "morning",
  sunrise: "morning",
  dawn: "morning",
  sunset: "evening",
  dusk: "evening",
  night: "night",
  evenings: "evening",
  gaming: "game",
  games: "game",
  puzzles: "puzzle",
  studying: "study",
  studies: "study",
};

export function concepts(value: string): string[] {
  const words =
    value
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return [
    ...new Set(
      words
        .filter((word) => !stop.has(word) && word.length >= 2)
        .map((word) => synonyms[word] ?? word)
    ),
  ].sort();
}
function overlap(a: string[], b: string[]) {
  const other = new Set(b);
  const common = a.filter((x) => other.has(x)).length;
  return common / (a.length + b.length - common || 1);
}
type Prompt = { prompt: string; option_a: string; option_b: string };
export function similarity(a: Prompt, b: Prompt) {
  const prompt = overlap(concepts(a.prompt), concepts(b.prompt));
  const options = overlap(
    concepts(a.option_a + " " + a.option_b),
    concepts(b.option_a + " " + b.option_b)
  );
  return Math.round((0.78 * prompt + 0.22 * options) * 100) / 100;
}
export function searchConcepts(q: Prompt) {
  return concepts(q.prompt + " " + q.option_a + " " + q.option_b);
}

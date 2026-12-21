/**
 * @file telepathy.ts
 * @package @oddly/shared
 *
 * Telepathy (Instinct Sync) Domain Engine (Stage F3 / Phase 10C)
 * Implements:
 * - Low-cardinality question eligibility (Type 1 text or Type 4 image with <= 4 options)
 * - Selection logic for daily designated Telepathy question
 * - Admin drop validation rule (P10C.02)
 * - Mathematical luck baseline calculation: sum(p(a)^2) across option distribution (P10C.06)
 * - Running Sync score aggregation and 5-round unlock threshold (P10C.08)
 */

import type { AnswerFrequency } from "./types.js";

export interface QuestionLike {
  id: string;
  type: string;
  position?: number;
  format?: string;
  render_variant?: string;
  payload?: unknown;
  answer_options?: Array<{
    id?: string;
    label: string;
    value: string;
    display_order?: number;
    illustration_key?: string | null;
  }>;
  answerOptions?: Array<{
    id?: string;
    label: string;
    value: string;
    display_order?: number;
    illustration_key?: string | null;
  }>;
}

export interface SyncRoundRecord {
  hit: boolean | null;
  baseline_p: number;
}

export interface TelepathySyncSummary {
  total_rounds: number;
  matches: number;
  sync_score: number;
  baseline_score: number;
  lift: number;
  unlocked: boolean;
  min_rounds: number;
  adjusted_score?: number | null;
  confidence?: "developing" | "established";
  accuracy_interval?: [number,number] | null;
  adjusted_interval?: [number,number] | null;
}

export function telepathyOptions(question: QuestionLike) {
  const payload=question.payload as Record<string,unknown>|null|undefined;
  const rows=question.answerOptions?.length?question.answerOptions:question.answer_options?.length?question.answer_options:payload?.options??payload?.illustrations;
  if(!Array.isArray(rows))return [];
  return rows.flatMap((row,index)=>{
    if(!row||typeof row.value!=="string"||!row.value.trim()||typeof row.label!=="string"||!row.label.trim())return [];
    return [{id:typeof row.id==="string"?row.id:`opt-${index+1}`,label:row.label as string,value:row.value as string,display_order:typeof row.display_order==="number"?row.display_order:index+1,illustration_key:typeof row.illustration_key==="string"?row.illustration_key:null}];
  });
}

/**
 * Checks whether a question is eligible to be designated for Telepathy.
 * Per F20 / P10C.01:
 * - Must be Type 1 ("text") or Type 4 ("image")
 * - Must have between 2 and 4 options (low-cardinality)
 */
export function isEligibleTelepathyQuestion(question: QuestionLike): boolean {
  if (
    !question ||
    (question.type !== "text" &&
      question.type !== "image" &&
      question.type !== "meme" &&
      question.render_variant !== "meme")
  ) {
    return false;
  }

  if(question.format && !["pick1","scene"].includes(question.format))return false;
  const options=telepathyOptions(question);
  return options.length>=2&&options.length<=4&&new Set(options.map(o=>o.value)).size===options.length;
}

export function predictionBaseline(options: readonly string[], guess:string, stats: Array<{value:string;count:number}>, minPopulation=20) {
  if(!options.includes(guess)||options.length<2)throw Error("INVALID_GUESS");
  const counts=new Map(stats.filter(s=>options.includes(s.value)).map(s=>[s.value,Math.max(0,s.count)]));
  const population=options.reduce((sum,option)=>sum+(counts.get(option)??0),0);
  return population<minPopulation?1/options.length:((counts.get(guess)??0)+1)/(population+options.length);
}

/**
 * Selects the designated Telepathy question for a drop.
 * Priority:
 * 1. The first eligible Type 1 ("text") question.
 * 2. If no Type 1 question qualifies, the first eligible Type 4 ("image") question.
 * 3. If no image question qualifies, the first eligible meme question (render_variant === 'meme').
 * Returns null if no question meets the eligibility criteria.
 */
export function selectTelepathyQuestion<T extends QuestionLike>(questions: T[]): T | null {
  if (!Array.isArray(questions) || questions.length === 0) {
    return null;
  }

  // First try Type 1 text
  const textCandidate = questions.find(
    (q) => q.type === "text" && isEligibleTelepathyQuestion(q)
  );
  if (textCandidate) return textCandidate;

  // Next try Type 4 image
  const imageCandidate = questions.find(
    (q) => q.type === "image" && isEligibleTelepathyQuestion(q)
  );
  if (imageCandidate) return imageCandidate;

  // Next try meme question (render_variant === 'meme' or type === 'meme')
  const memeCandidate = questions.find(
    (q) =>
      (q.type === "meme" || q.render_variant === "meme") &&
      isEligibleTelepathyQuestion(q)
  );
  if (memeCandidate) return memeCandidate;

  return null;
}

/**
 * Admin Drop validation rule (P10C.02).
 * Rejects any Drop lacking an eligible low-cardinality Telepathy question.
 */
export function validateDropTelepathy(questions: QuestionLike[]): {
  valid: boolean;
  telepathyQuestionId: string | null;
  error?: string;
} {
  const selected = selectTelepathyQuestion(questions);
  if (!selected) {
    return {
      valid: false,
      telepathyQuestionId: null,
      error:
        "Drop validation failed: Drop lacks an eligible low-cardinality Telepathy question (requires Type 1 or Type 4 with 2 to 4 options).",
    };
  }
  return {
    valid: true,
    telepathyQuestionId: selected.id,
  };
}

/**
 * Calculates the expected agreement probability by random chance between two independent players:
 * Baseline = sum(p(a)^2) across all options of the question.
 *
 * Mathematical honesty guarantee (Rule 2):
 * If option distributions are skewed (e.g. 80% / 20%), the random chance of independent agreement
 * is 0.8^2 + 0.2^2 = 0.68, not the uniform 0.50.
 * If frequencies are unobserved (e.g. zero submissions), defaults to 1 / optionCount (e.g. 0.25).
 */
export function calculateLuckBaseline(
  questionId: string,
  frequencies: AnswerFrequency[],
  defaultOptionCount: number = 4
): number {
  const qFreqs = frequencies.filter((f) => f.question_id === questionId);
  if (qFreqs.length === 0) {
    return defaultOptionCount > 0 ? 1 / defaultOptionCount : 0.25;
  }

  const sumSquared = qFreqs.reduce((sum, f) => sum + Math.pow(f.probability, 2), 0);
  // Clamped strictly between 0 and 1
  return Math.min(1, Math.max(0, sumSquared));
}

/**
 * Aggregates composite Sync summary from historical Telepathy rounds.
 * Per F20 / P10C.08:
 * - Requires min_rounds (default: 5) to unlock and display the score to eliminate early sample variance.
 */
export function calculateSyncScore(
  rounds: SyncRoundRecord[],
  minRounds: number = 5
): TelepathySyncSummary {
  const completedRounds = rounds.filter((r) => r.hit !== null);
  const totalRounds = completedRounds.length;
  const matches = completedRounds.filter((r) => r.hit === true).length;

  const syncScore = totalRounds > 0 ? matches / totalRounds : 0;
  const baselineSum = completedRounds.reduce((acc, r) => acc + (Number.isFinite(r.baseline_p)?Math.max(0,Math.min(1,r.baseline_p)):0.25), 0);
  const baselineScore = totalRounds > 0 ? baselineSum / totalRounds : 0.25;
  const lift = syncScore - baselineScore;
  const denominator=totalRounds-baselineSum;
  const adjusted=denominator>0?Math.max(0,Math.min(1,(matches-baselineSum)/denominator)):null;
  const z=1.96;
  const scale=totalRounds?1+z*z/totalRounds:1;
  const center=totalRounds?(syncScore+z*z/(2*totalRounds))/scale:0;
  const margin=totalRounds?z*Math.sqrt((syncScore*(1-syncScore)+z*z/(4*totalRounds))/totalRounds)/scale:0;

  return {
    total_rounds: totalRounds,
    matches,
    sync_score: Math.round(syncScore * 1000) / 1000,
    baseline_score: Math.round(baselineScore * 1000) / 1000,
    lift: Math.round(lift * 1000) / 1000,
    unlocked: totalRounds >= minRounds,
    min_rounds: minRounds,
    adjusted_score:adjusted===null?null:Math.round(adjusted*1000)/1000,
    confidence:totalRounds<minRounds?"developing":"established",
    accuracy_interval:totalRounds?[Math.max(0,center-margin),Math.min(1,center+margin)]:null,
  };
}

/** Cluster the two directions of the same day before estimating pair uncertainty. */
export function calculatePairSyncScore(rounds:Array<SyncRoundRecord & {cluster:string}>,minClusters=5):TelepathySyncSummary {
  const summary=calculateSyncScore(rounds,minClusters);
  const completed=rounds.filter(r=>r.hit!==null);
  const clusters=new Map<string,{hits:number;expected:number;count:number}>();
  for(const r of completed){
    const group=clusters.get(r.cluster)??{hits:0,expected:0,count:0};
    group.hits+=Number(r.hit);
    group.expected+=Number.isFinite(r.baseline_p)?Math.max(0,Math.min(1,r.baseline_p)):.25;
    group.count++;
    clusters.set(r.cluster,group);
  }
  if(clusters.size<Math.max(2,minClusters))return {...summary,unlocked:false,confidence:"developing",accuracy_interval:null,adjusted_interval:null};
  const groups=[...clusters.values()];
  const count=completed.length,expected=groups.reduce((sum,g)=>sum+g.expected,0);
  const raw=summary.matches/count,denominator=count-expected;
  const adjusted=denominator>0?(summary.matches-expected)/denominator:null;
  const interval=(center:number,scale:number,residual:(g:{hits:number;expected:number;count:number})=>number):[number,number]=>{
    const variance=groups.reduce((sum,g)=>sum+residual(g)**2,0)*groups.length/(groups.length-1);
    const radius=1.96*Math.sqrt(variance)/scale;
    const clamp=(x:number)=>Math.min(1,Math.max(0,x));
    return [clamp(center-radius),clamp(center+radius)];
  };
  return {...summary,confidence:"established",accuracy_interval:interval(raw,count,g=>g.hits-raw*g.count),adjusted_interval:adjusted===null?null:interval(adjusted,denominator,g=>g.hits-g.expected-adjusted*(g.count-g.expected))};
}


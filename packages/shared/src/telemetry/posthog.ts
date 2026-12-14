/**
 * @file posthog.ts
 * @package @oddly/shared
 *
 * P12.01 & P12.02: Privacy-safe PostHog telemetry and G0/G1 funnel definitions.
 */

import { scrubPii } from "../observability/pii-scrubber.js";

export type LifecycleEventName =
  | "lane_viewed"
  | "lane_selected"
  | "drop_viewed"
  | "question_answered"
  | "submission_completed"
  | "result_viewed"
  | "share_tapped"
  | "keep_sent"
  | "keep_accepted"
  | "unlock_reached";

export interface PostHogEvent {
  event: LifecycleEventName;
  distinct_id: string;
  properties: Record<string, unknown>;
  timestamp: string;
}

export const POSTHOG_G0_G1_FUNNEL_SPEC = {
  g0_alpha: {
    target_players: 50,
    steps: [
      "lane_viewed",
      "drop_viewed",
      "submission_completed",
      "result_viewed",
      "share_tapped",
    ],
    retention_windows_days: [1, 7],
  },
  g1_beta: {
    target_players: 1000,
    steps: [
      "lane_viewed",
      "lane_selected",
      "drop_viewed",
      "submission_completed",
      "result_viewed",
      "keep_sent",
      "unlock_reached",
    ],
    retention_windows_days: [1, 7, 28],
  },
} as const;

export function buildPostHogEvent(
  event: LifecycleEventName,
  distinctId: string,
  properties: Record<string, unknown> = {},
  analyticsConsented = false
): PostHogEvent | null {
  if (!analyticsConsented) {
    return null;
  }

  const scrubbed = scrubPii(properties);
  return {
    event,
    distinct_id: distinctId,
    properties: {
      ...scrubbed,
      $ip: undefined,
      app: "oddly",
    },
    timestamp: new Date().toISOString(),
  };
}

export async function capturePostHogEvent(
  event: LifecycleEventName,
  distinctId: string,
  properties: Record<string, unknown>,
  options: {
    analyticsConsented: boolean;
    apiKey?: string;
    host?: string;
  }
): Promise<boolean> {
  const payload = buildPostHogEvent(
    event,
    distinctId,
    properties,
    options.analyticsConsented
  );
  if (!payload || !options.apiKey || typeof fetch !== "function") {
    return false;
  }

  const host = (options.host || "https://app.posthog.com").replace(/\/+$/, "");
  try {
    const res = await fetch(`${host}/capture/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: options.apiKey,
        ...payload,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}


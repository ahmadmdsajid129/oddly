"use client";

import {
  capturePostHogEvent,
  initSentry,
  captureExceptionSafe,
  type LifecycleEventName,
} from "@oddly/shared/web-telemetry";

let sentryInitialized = false;

export function ensureWebObservability() {
  if (!sentryInitialized) {
    initSentry({
      service: "web",
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NODE_ENV || "development",
    });
    sentryInitialized = true;
  }
}

export function trackLifecycle(
  event: LifecycleEventName,
  distinctId: string,
  properties: Record<string, unknown> = {},
  analyticsConsented = false
) {
  ensureWebObservability();
  return capturePostHogEvent(event, distinctId, properties, {
    analyticsConsented,
    apiKey: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  });
}

export function reportWebError(
  error: unknown,
  context?: Record<string, unknown>
) {
  ensureWebObservability();
  return captureExceptionSafe(error, context);
}


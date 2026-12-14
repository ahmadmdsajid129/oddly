/**
 * @file sentry.ts
 * @package @oddly/shared
 *
 * P12.03: Lightweight, PII-scrubbed Sentry error & performance tracing client for Web, API, and Worker.
 */

import { scrubPii, scrubStringPii } from "./pii-scrubber.js";

export interface SentryConfig {
  service: "web" | "api" | "worker" | "admin";
  dsn?: string;
  environment?: string;
  release?: string;
  tracesSampleRate?: number;
}

export interface SentryEventPayload {
  event_id: string;
  timestamp: string;
  platform: "javascript";
  level: "error" | "warning" | "info";
  environment: string;
  release?: string;
  tags: Record<string, string>;
  exception?: {
    values: Array<{ type: string; value: string }>;
  };
  extra?: Record<string, unknown>;
}

let activeConfig: SentryConfig | null = null;

function randomHex(len: number): string {
  let out = "";
  while (out.length < len) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out.slice(0, len);
}

export function initSentry(config: SentryConfig): SentryConfig {
  activeConfig = {
    environment: "development",
    tracesSampleRate: 0.1,
    ...config,
  };
  return activeConfig;
}

export function getSentryConfig(): SentryConfig | null {
  return activeConfig;
}

export function buildSentryEvent(
  error: unknown,
  context?: Record<string, unknown>,
  cfgOverride?: Partial<SentryConfig>
): SentryEventPayload {
  const cfg = { ...activeConfig, ...cfgOverride };
  const errObj = error instanceof Error ? error : new Error(String(error));

  return {
    event_id: randomHex(32),
    timestamp: new Date().toISOString(),
    platform: "javascript",
    level: "error",
    environment: cfg.environment ?? "development",
    release: cfg.release,
    tags: {
      service: cfg.service ?? "api",
    },
    exception: {
      values: [
        {
          type: errObj.name || "Error",
          value: scrubStringPii(errObj.message || "Unknown error"),
        },
      ],
    },
    extra: context ? scrubPii(context) : undefined,
  };
}

export async function captureExceptionSafe(
  error: unknown,
  context?: Record<string, unknown>
): Promise<SentryEventPayload> {
  const payload = buildSentryEvent(error, context);
  const dsn = activeConfig?.dsn;

  if (dsn && typeof fetch === "function") {
    try {
      const parsed = new URL(dsn);
      const projectId = parsed.pathname.replace(/^\/+/, "");
      const key = parsed.username;
      const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
      await fetch(storeUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${key}`,
        },
        body: JSON.stringify(payload),
      }).catch(() => {});
    } catch {
      // Never throw from observability capture
    }
  }

  return payload;
}


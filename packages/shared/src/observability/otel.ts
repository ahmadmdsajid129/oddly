/**
 * @file otel.ts
 * @package @oddly/shared
 *
 * P12.09: W3C Trace Context (traceparent) & lightweight span timing for distributed tracing.
 */

export interface TraceContext {
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  sampled: boolean;
}

function randomHex(length: number): string {
  let out = "";
  while (out.length < length) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out.slice(0, length);
}

export function parseTraceparent(header: string | undefined): TraceContext | null {
  if (!header) return null;
  const parts = header.trim().split("-");
  if (parts.length !== 4) return null;
  const [version, traceId, parentSpanId, flags] = parts;
  if (
    version !== "00" ||
    !/^[0-9a-f]{32}$/.test(traceId) ||
    !/^[0-9a-f]{16}$/.test(parentSpanId)
  ) {
    return null;
  }
  return {
    traceId,
    spanId: randomHex(16),
    parentSpanId,
    sampled: (parseInt(flags, 16) & 1) === 1,
  };
}

export function createTraceContext(incomingHeader?: string): TraceContext {
  const parsed = parseTraceparent(incomingHeader);
  if (parsed) return parsed;
  return {
    traceId: randomHex(32),
    spanId: randomHex(16),
    sampled: true,
  };
}

export function formatTraceparent(ctx: TraceContext): string {
  const flags = ctx.sampled ? "01" : "00";
  return `00-${ctx.traceId}-${ctx.spanId}-${flags}`;
}

export async function withSpan<T>(
  name: string,
  ctx: TraceContext,
  fn: () => Promise<T>
): Promise<{ result: T; durationMs: number; spanName: string; traceId: string }> {
  const started = Date.now();
  const result = await fn();
  return {
    result,
    durationMs: Date.now() - started,
    spanName: name,
    traceId: ctx.traceId,
  };
}


#!/usr/bin/env node
/**
 * @file uptime-check.mjs
 *
 * Phase D3 (D3.02): External Uptime & 07:00 IST Drop Availability Probe.
 * Probes /health, /ready, and /v1/lanes on API_URL, and optionally dispatches
 * a structured alert to ALERT_WEBHOOK_URL on failure or --test-alert.
 */

const API_URL = (process.env.API_URL || "http://localhost:4000").replace(/\/$/, "");
const WEBHOOK_URL = process.env.ALERT_WEBHOOK_URL || "";
const testAlert = process.argv.includes("--test-alert");

async function dispatchAlert(title, details) {
  const payload = {
    service: "oddly",
    severity: "critical",
    title,
    details,
    timestamp: new Date().toISOString(),
  };
  console.error("[ODDLY_ALERT]", JSON.stringify(payload));
  if (WEBHOOK_URL) {
    try {
      await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error("[ODDLY_ALERT] Webhook delivery failed:", err.message);
    }
  }
}

async function checkEndpoint(path) {
  const res = await fetch(`${API_URL}${path}`, { signal: AbortSignal.timeout(5000) });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body };
}

async function main() {
  if (testAlert) {
    await dispatchAlert("Synthetic Test Alert", { reason: "D3.02 manual alert verification" });
  }

  const results = {
    health: await checkEndpoint("/health"),
    ready: await checkEndpoint("/ready"),
    lanes: await checkEndpoint("/v1/lanes"),
  };

  const healthOk = results.health.status === 200;
  const readyOk = results.ready.status === 200;
  const lanesOk = results.lanes.status === 200 && Array.isArray(results.lanes.body?.lanes);

  console.log(
    JSON.stringify(
      {
        apiUrl: API_URL,
        health: results.health.status,
        ready: results.ready.status,
        lanes: results.lanes.status,
        openLanes: Array.isArray(results.lanes.body?.lanes)
          ? results.lanes.body.lanes.filter((l) => l.status === "open").map((l) => l.slug)
          : [],
        ok: healthOk && readyOk && lanesOk,
      },
      null,
      2
    )
  );

  if (!healthOk || !readyOk || !lanesOk) {
    await dispatchAlert("Uptime / Drop Availability Check Failed", results);
    process.exit(1);
  }
}

main().catch(async (err) => {
  await dispatchAlert("Uptime Probe Exception", { message: err.message });
  process.exit(1);
});


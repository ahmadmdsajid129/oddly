/**
 * @file k6-spike-stress-soak.js
 * P13.02, P13.03, P13.04, P13.11:
 *   k6 load, stress, and 2-hour soak script for the 07:00 IST Oddly Drop spike.
 *
 * Usage:
 *   k6 run -e MODE=spike -e BASE_URL=http://localhost:4000 infra/loadtest/k6-spike-stress-soak.js
 *   k6 run -e MODE=stress -e BASE_URL=http://localhost:4000 infra/loadtest/k6-spike-stress-soak.js
 *   k6 run -e MODE=soak -e BASE_URL=http://localhost:4000 infra/loadtest/k6-spike-stress-soak.js
 */

import http from "k6/http";
import { check, sleep } from "k6";

const BASE_URL = __ENV.BASE_URL || "http://localhost:4000";
const MODE = __ENV.MODE || "spike";

const SCENARIOS = {
  spike: {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "30s", target: 100 },
      { duration: "2m", target: 500 },
      { duration: "30s", target: 0 },
    ],
  },
  stress: {
    executor: "ramping-vus",
    startVUs: 50,
    stages: [
      { duration: "1m", target: 500 },
      { duration: "2m", target: 1500 },
      { duration: "1m", target: 0 },
    ],
  },
  soak: {
    executor: "constant-vus",
    vus: 100,
    duration: "2h",
  },
};

export const options = {
  scenarios: {
    active_run: SCENARIOS[MODE] || SCENARIOS.spike,
  },
  thresholds: {
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
  },
};

export default function () {
  const healthRes = http.get(`${BASE_URL}/health`);
  check(healthRes, {
    "health status 200": (r) => r.status === 200,
  });

  const lanesRes = http.get(`${BASE_URL}/v1/lanes`);
  check(lanesRes, {
    "lanes status 200 or 503": (r) => r.status === 200 || r.status === 503,
  });

  sleep(0.5);
}


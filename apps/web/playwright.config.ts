import { defineConfig, devices } from "@playwright/test";

const studioUrl = process.env.STUDIO_TEST_URL;
const studioPort = studioUrl ? new URL(studioUrl).port || "3138" : "3138";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60 * 1000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : 2,
  reporter: "html",
  use: {
    baseURL: process.env.ODDLY_E2E_URL || "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: "chrome",
      },
    },
    {
      name: "mobile-chrome",
      use: {
        ...devices["Pixel 5"],
        channel: "chrome",
      },
    },
  ],
  webServer: [
    {
      command: process.env.ODDLY_E2E_URL
        ? "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3137"
        : "pnpm start",
      url: process.env.ODDLY_E2E_URL || "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 120 * 1000,
    },
    ...(studioUrl
      ? [
          {
            command: `node ../admin/node_modules/next/dist/bin/next start ../admin --hostname 127.0.0.1 --port ${studioPort}`,
            url: new URL("/studio", studioUrl).href,
            reuseExistingServer: true,
            timeout: 120000,
          },
        ]
      : []),
  ],
});

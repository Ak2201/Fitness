import { defineConfig, devices } from "@playwright/test";

/**
 * By default Playwright starts its own dev server on port 3100. Next.js allows only one dev server
 * per project, so if one is already running, point the tests at it instead:
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e
 */
const PORT = 3100;
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 240_000, // a fresh dev server compiles each page on first visit
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: external ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    ...devices["Pixel 7"], // mobile-first app: test at phone size
    // E2E_DARK=1 runs everything with the phone in dark mode (the app follows it by default).
    colorScheme: process.env.E2E_DARK ? "dark" : "light",
  },
  projects: [{ name: "chromium-mobile", use: { browserName: "chromium" } }],
  webServer: external
    ? undefined
    : {
        command: `npm run dev -- --port ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});

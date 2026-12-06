import { defineConfig, devices } from "@playwright/test";

// Smoke tests against the production build served by `vite preview` (Phase 04).
export default defineConfig({
  testDir: "e2e",
  // Tests share the emulator accounts, so they run one at a time.
  fullyParallel: false,
  workers: 1,
  // Sign-in through the emulator pop-up takes a few seconds per account.
  timeout: 60_000,
  globalSetup: "./e2e/global-setup.ts",
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: "http://127.0.0.1:4173", trace: "retain-on-failure" },
  // Phase 09: the same suite in the three engines. `npm run e2e` runs Chromium (the per-change
  // gate); `npm run e2e:all` runs all three (CI installs WebKit's system libraries).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "npm run build && npm run preview",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

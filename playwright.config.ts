import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "test/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Each worker has its own test server and fakes (test/e2e/fixtures.ts), so the
  // workers run tests at the same time.
  fullyParallel: true,
  reporter: process.env.CI ? "github" : "list",
  use: {
    // A trace makes each test slower, because it records each action. Local runs
    // do not record traces. To get the trace of a failed test, run the failed
    // tests again with "npx playwright test --last-failed --trace on".
    trace: process.env.CI ? "retain-on-failure" : "off",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});

import { defineConfig } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  workers: 1, // tests share one database and build on each other's titles
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: `http://localhost:${port}`,
    // Uses the locally installed Chrome; in CI run `pnpm exec playwright install chromium` instead.
    channel: process.env.CI ? undefined : "chrome",
    headless: true,
  },
  // Runs the production build (`pnpm build` first) against the test database and local S3.
  webServer: {
    command: `pnpm -s next start -p ${port}`,
    url: `http://localhost:${port}/about`,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: "postgres://movieflix:movieflix@localhost:5433/movieflix_test",
      // 61 s with a 60 s safety margin: every URL counts as expired a second after it is issued,
      // so the player's refresh path runs on any seek.
      PLAY_URL_TTL_SECONDS: "61",
      PLAY_RATE_LIMIT_PER_MINUTE: "500",
    },
  },
});

import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 180000,
  expect: { timeout: 12000 },
  use: {
    actionTimeout: 8000,
    channel: process.env.NG_BROWSER ?? "chrome",
    trace: "off",
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 960 },
  },
});

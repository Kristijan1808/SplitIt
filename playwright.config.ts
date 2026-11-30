import { defineConfig, devices } from "@playwright/test";

/**
 * Testovi u pregledniku (web + Expo web). Rade s pravim API-jem i bazom i STVARAJU podatke
 * (korisnike, grupe, račune) — pokreći ih samo na testnoj bazi, nikad na produkciji.
 * Vidi e2e/README.md.
 */
const WEB = process.env.E2E_WEB_URL ?? "http://127.0.0.1:5173";
const EXPO = process.env.E2E_EXPO_URL ?? "http://localhost:8081";
const chrome = process.env.E2E_CHROME ? { executablePath: process.env.E2E_CHROME } : {};

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/report" }]],
  outputDir: "e2e/results",
  use: { trace: "retain-on-failure", screenshot: "only-on-failure", launchOptions: chrome, locale: "hr-HR" },
  projects: [
    { name: "web", testMatch: /web\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, baseURL: WEB } },
    { name: "web-desktop", testMatch: /web-desktop\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 900 }, baseURL: WEB } },
    { name: "expo-web", testMatch: /expo\.spec\.ts/, use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, baseURL: EXPO } },
  ],
});

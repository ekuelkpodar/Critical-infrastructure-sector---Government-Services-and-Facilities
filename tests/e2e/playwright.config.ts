import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// The suite starts its own API and production web build on separate ports, with a new throwaway database.
// It never touches data/atlas.db or a stack that is already running.
const WEB = 3100, API = 8100;
process.env.ATLAS_E2E_DIR ??= mkdtempSync(join(tmpdir(), "atlas-e2e-"));
const env = {
  ATLAS_DATABASE_URL: `sqlite:///${process.env.ATLAS_E2E_DIR}/atlas.db`,
  ATLAS_API_URL: `http://127.0.0.1:${API}`,
  ATLAS_PUBLIC_URL: `http://localhost:${WEB}`,
  ATLAS_DIST_DIR: ".next-e2e",
  ATLAS_BOOTSTRAP_ADMIN_EMAIL: "admin@atlas-tests.org",
  ATLAS_ANTHROPIC_API_KEY: "",
  ATLAS_AUTH_RATE_LIMIT_PER_MINUTE: "1000",
  ATLAS_RATE_LIMIT_PER_MINUTE: "100000",
  ATLAS_RATE_LIMIT_MULTIPLIER: "1000",
  NEXT_TELEMETRY_DISABLED: "1",
};
const executablePath = process.env.ATLAS_CHROMIUM || undefined;

export default defineConfig({
  testDir: ".",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [["list"]],
  outputDir: "../../test-results",
  use: { baseURL: `http://localhost:${WEB}`, trace: "retain-on-failure", launchOptions: { executablePath } },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: [
    { command: `uv run atlas migrate && uv run atlas seed --quiet && uv run atlas serve --port ${API}`, url: `http://127.0.0.1:${API}/api/health`, reuseExistingServer: false, cwd: "../..", timeout: 180_000, env },
    { command: `pnpm --filter @atlas/web build && pnpm --filter @atlas/web exec next start -p ${WEB}`, url: `http://localhost:${WEB}/icon.svg`, reuseExistingServer: false, cwd: "../..", timeout: 240_000, env },
  ],
});

import { defineConfig, devices } from "@playwright/test";

// Builds the static export and serves it from the real FastAPI backend,
// the same setup as the Docker container, with a fresh temporary database.
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  use: {
    baseURL: "http://127.0.0.1:8100",
    trace: "retain-on-failure",
  },
  webServer: {
    command:
      "npm run build && cd ../backend && STATIC_DIR=../frontend/out DB_PATH=$(mktemp -d)/e2e.db uv run uvicorn app.main:app --host 127.0.0.1 --port 8100",
    url: "http://127.0.0.1:8100/api/health",
    reuseExistingServer: false,
    timeout: 180_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});

import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;
const DATABASE_URL = "file:./prisma/e2e.db";

// Password note ai test: il database e2e viene ricreato a ogni esecuzione.
export const E2E_ADMIN_PASSWORD = "admin-iniziale-e2e";
export const E2E_DEMO_PASSWORD = "prova-delpozzo";

export default defineConfig({
  testDir: "tests/e2e",
  // I test condividono il database (es. il cambio password dell'admin): esecuzione in serie.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `rm -f prisma/e2e.db && npx prisma migrate deploy && npx prisma db seed && npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL,
      NEXT_DIST_DIR: ".next-e2e",
      AUTH_SECRET: process.env.AUTH_SECRET ?? "segreto-solo-per-i-test-e2e-non-usare-in-produzione",
      SEED_ADMIN_PASSWORD: E2E_ADMIN_PASSWORD,
      SEED_DEMO_PASSWORD: E2E_DEMO_PASSWORD,
    },
  },
});

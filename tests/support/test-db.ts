// Database SQLite temporaneo con le migrazioni applicate, per i test di integrazione.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export function createTestDatabase(): { url: string; cleanup: () => void } {
  const dir = mkdtempSync(path.join(tmpdir(), "prenotazione-aule-test-"));
  const url = `file:${path.join(dir, "test.db")}`;
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
  return { url, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

// Login con password: verifica credenziali, utenti disattivati, rate limiting e AuditLog.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";

let db: ReturnType<typeof createTestDatabase>;
let authenticateWithPassword: typeof import("@/lib/auth/login").authenticateWithPassword;
let prisma: typeof import("@/lib/db").prisma;

beforeAll(async () => {
  db = createTestDatabase();
  // lib/db legge DATABASE_URL all'import: va impostata prima.
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  ({ authenticateWithPassword } = await import("@/lib/auth/login"));
  const { hashPassword } = await import("@/lib/auth/password");

  const passwordHash = await hashPassword("password-corretta");
  await prisma.user.createMany({
    data: [
      { username: "m.rossi", displayName: "Mario Rossi", passwordHash },
      { username: "disattivato", displayName: "Ex docente", passwordHash, active: false },
    ],
  });
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.loginAttempt.deleteMany();
  await prisma.auditLog.deleteMany();
});

describe("authenticateWithPassword", () => {
  it("accetta credenziali corrette (username senza distinzione di maiuscole)", async () => {
    const result = await authenticateWithPassword("M.Rossi", "password-corretta", "203.0.113.1");
    expect(result).toMatchObject({ ok: true, user: { displayName: "Mario Rossi" } });
  });

  it("rifiuta password errata, utente inesistente e utente disattivato, registrandoli nell'AuditLog", async () => {
    expect(await authenticateWithPassword("m.rossi", "sbagliata", "203.0.113.1")).toEqual({ ok: false, reason: "invalid" });
    expect(await authenticateWithPassword("nessuno", "qualsiasi", "203.0.113.1")).toEqual({ ok: false, reason: "invalid" });
    expect(await authenticateWithPassword("disattivato", "password-corretta", "203.0.113.1")).toEqual({
      ok: false,
      reason: "invalid",
    });

    const logs = await prisma.auditLog.findMany({ where: { action: "LOGIN_FAILED" } });
    expect(logs).toHaveLength(3);
    // Le password non finiscono mai nel registro.
    expect(JSON.stringify(logs)).not.toMatch(/sbagliata|password-corretta|qualsiasi/);
  });

  it("dopo 5 tentativi falliti blocca lo username, anche con la password giusta", async () => {
    for (let i = 0; i < 5; i++) await authenticateWithPassword("m.rossi", "sbagliata", `198.51.100.${i}`);
    expect(await authenticateWithPassword("m.rossi", "password-corretta", "198.51.100.99")).toEqual({
      ok: false,
      reason: "blocked",
    });
    expect(await prisma.auditLog.count({ where: { action: "LOGIN_BLOCKED" } })).toBe(1);
  });

  it("dopo 5 tentativi falliti dallo stesso IP blocca quell'IP", async () => {
    for (let i = 0; i < 5; i++) await authenticateWithPassword(`utente${i}`, "x", "192.0.2.50");
    expect(await authenticateWithPassword("m.rossi", "password-corretta", "192.0.2.50")).toEqual({
      ok: false,
      reason: "blocked",
    });
    // Da un altro IP l'utente entra.
    expect((await authenticateWithPassword("m.rossi", "password-corretta", "192.0.2.51")).ok).toBe(true);
  });

  it("i tentativi più vecchi di 15 minuti non contano", async () => {
    const old = new Date(Date.now() - 16 * 60 * 1000);
    await prisma.loginAttempt.createMany({
      data: Array.from({ length: 5 }, () => ({ username: "m.rossi", ip: "192.0.2.1", success: false, createdAt: old })),
    });
    expect((await authenticateWithPassword("m.rossi", "password-corretta", "192.0.2.1")).ok).toBe(true);
  });
});

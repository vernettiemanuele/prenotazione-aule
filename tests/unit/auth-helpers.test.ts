import { describe, expect, it } from "vitest";
import {
  generateTemporaryPassword,
  hashPassword,
  MIN_PASSWORD_LENGTH,
  verifyPassword,
} from "@/lib/auth/password";
import {
  ATTEMPT_WINDOW_MS,
  attemptWindowStart,
  clientIpFromHeaders,
  isLoginBlocked,
  MAX_FAILED_ATTEMPTS,
} from "@/lib/auth/rate-limit";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { changePasswordSchema, loginSchema } from "@/lib/validation/auth";

describe("password", () => {
  it("hash argon2id verificabile, e diverso dalla password", async () => {
    const hash = await hashPassword("una-password-lunga");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(hash).not.toContain("una-password-lunga");
    expect(await verifyPassword(hash, "una-password-lunga")).toBe(true);
    expect(await verifyPassword(hash, "password-sbagliata")).toBe(false);
  });

  it("un hash malformato non lancia eccezioni", async () => {
    expect(await verifyPassword("non-un-hash", "qualsiasi")).toBe(false);
  });

  it("le password temporanee rispettano la lunghezza minima", () => {
    expect(generateTemporaryPassword().length).toBeGreaterThanOrEqual(MIN_PASSWORD_LENGTH);
    expect(generateTemporaryPassword(4).length).toBe(MIN_PASSWORD_LENGTH);
    expect(generateTemporaryPassword()).not.toBe(generateTemporaryPassword());
  });
});

describe("rate limiting del login", () => {
  it(`blocca dopo ${MAX_FAILED_ATTEMPTS} tentativi falliti per username`, () => {
    expect(isLoginBlocked({ byUsername: MAX_FAILED_ATTEMPTS - 1, byIp: 0 })).toBe(false);
    expect(isLoginBlocked({ byUsername: MAX_FAILED_ATTEMPTS, byIp: 0 })).toBe(true);
  });

  it("blocca dopo troppi tentativi falliti dallo stesso IP", () => {
    expect(isLoginBlocked({ byUsername: 0, byIp: MAX_FAILED_ATTEMPTS })).toBe(true);
  });

  it("senza IP noto limita solo per username", () => {
    expect(isLoginBlocked({ byUsername: 0, byIp: null })).toBe(false);
  });

  it("la finestra è di 15 minuti", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    expect(now.getTime() - attemptWindowStart(now).getTime()).toBe(ATTEMPT_WINDOW_MS);
    expect(ATTEMPT_WINDOW_MS).toBe(15 * 60 * 1000);
  });

  it("legge l'IP del client dagli header del reverse proxy", () => {
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
    expect(clientIpFromHeaders(new Headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIpFromHeaders(new Headers())).toBeNull();
  });
});

describe("redirect dopo il login", () => {
  it("accetta solo percorsi interni", () => {
    expect(safeRedirectPath("/prenotazioni?x=1")).toBe("/prenotazioni?x=1");
    expect(safeRedirectPath("https://esempio.invalid")).toBe("/");
    expect(safeRedirectPath("//esempio.invalid")).toBe("/");
    expect(safeRedirectPath("/\\esempio.invalid")).toBe("/");
    expect(safeRedirectPath("/login")).toBe("/");
    expect(safeRedirectPath(undefined)).toBe("/");
  });
});

describe("validazione", () => {
  it("normalizza lo username", () => {
    expect(loginSchema.parse({ username: "  M.Rossi ", password: "x" }).username).toBe("m.rossi");
  });

  it("la nuova password deve avere almeno 10 caratteri e coincidere con la conferma", () => {
    const base = { currentPassword: "vecchia-password" };
    expect(changePasswordSchema.safeParse({ ...base, newPassword: "corta", confirmPassword: "corta" }).success).toBe(false);
    expect(
      changePasswordSchema.safeParse({ ...base, newPassword: "abbastanza-lunga", confirmPassword: "diversa-davvero" }).success,
    ).toBe(false);
    expect(
      changePasswordSchema.safeParse({ ...base, newPassword: "abbastanza-lunga", confirmPassword: "abbastanza-lunga" }).success,
    ).toBe(true);
  });

  it("la nuova password deve essere diversa dall'attuale", () => {
    const same = "stessa-password";
    expect(
      changePasswordSchema.safeParse({ currentPassword: same, newPassword: same, confirmPassword: same }).success,
    ).toBe(false);
  });
});

// Gestione utenti dall'area admin: creazione, modifica, protezioni sull'admin, reset, import.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let users: typeof import("@/lib/server/user-service");
let verifyPassword: typeof import("@/lib/auth/password").verifyPassword;
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let admin: { id: string; role: "ADMIN" };

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  users = await import("@/lib/server/user-service");
  ({ verifyPassword } = await import("@/lib/auth/password"));
  ({ BookingError } = await import("@/lib/booking/errors"));
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.auditLog.deleteMany();
  await prisma.loginAttempt.deleteMany();
  await prisma.user.deleteMany();
  admin = { id: (await prisma.user.create({ data: { username: "admin", displayName: "Admin", role: "ADMIN" } })).id, role: "ADMIN" };
});

async function errorOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  return error as InstanceType<typeof BookingError>;
}

describe("utenti", () => {
  it("crea un utente con password temporanea da cambiare", async () => {
    const { id, password } = await users.createUser(admin, { username: " M.Rossi ", displayName: "Mario Rossi", email: "M.Rossi@Scuola.it", role: "TEACHER" });
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(user).toMatchObject({ username: "m.rossi", email: "m.rossi@scuola.it", mustChangePassword: true, role: "TEACHER" });
    expect(await verifyPassword(user.passwordHash!, password)).toBe(true);
    expect(await prisma.auditLog.count({ where: { action: "USER_CREATED" } })).toBe(1);
  });

  it("username ed email devono essere unici e validi", async () => {
    await users.createUser(admin, { username: "m.rossi", displayName: "Mario Rossi", email: "m@s.it", role: "TEACHER" });
    expect((await errorOf(users.createUser(admin, { username: "m.rossi", displayName: "X", email: null, role: "TEACHER" }))).code).toBe("CONFLICT");
    expect((await errorOf(users.createUser(admin, { username: "altro", displayName: "X", email: "m@s.it", role: "TEACHER" }))).code).toBe("CONFLICT");
    const invalid = await errorOf(users.createUser(admin, { username: "Nome Cognome", displayName: "", email: "x", role: "TEACHER" }));
    expect(invalid.messages).toHaveLength(3);
  });

  it("modifica ruolo e stato; l'admin non si toglie i permessi e resta almeno un admin", async () => {
    const { id } = await users.createUser(admin, { username: "l.bianchi", displayName: "Laura Bianchi", email: null, role: "TEACHER" });
    await users.updateUser(admin, id, { displayName: "Laura Bianchi", email: null, role: "STAFF", active: false });
    expect(await prisma.user.findUniqueOrThrow({ where: { id } })).toMatchObject({ role: "STAFF", active: false });

    expect((await errorOf(users.updateUser(admin, admin.id, { displayName: "Admin", email: null, role: "STAFF", active: true }))).code).toBe("VALIDATION");
    const other = await prisma.user.create({ data: { username: "admin2", displayName: "Admin 2", role: "ADMIN" } });
    // Con un secondo admin attivo, l'altro può essere declassato; poi non più.
    await users.updateUser(admin, other.id, { displayName: "Admin 2", email: null, role: "TEACHER", active: true });
    expect(await prisma.user.count({ where: { role: "ADMIN", active: true } })).toBe(1);
  });

  it("reset della password: nuova password temporanea e tentativi falliti azzerati", async () => {
    const { id } = await users.createUser(admin, { username: "g.verdi", displayName: "Giulia Verdi", email: null, role: "TEACHER" });
    await prisma.user.update({ where: { id }, data: { mustChangePassword: false } });
    await prisma.loginAttempt.create({ data: { username: "g.verdi", ip: "1.2.3.4", success: false } });
    const { password } = await users.resetPassword(admin, id);
    const user = await prisma.user.findUniqueOrThrow({ where: { id } });
    expect(user.mustChangePassword).toBe(true);
    expect(await verifyPassword(user.passwordHash!, password)).toBe(true);
    expect(await prisma.loginAttempt.count()).toBe(0);
  });

  it("import CSV: anteprima, utenti già presenti saltati, tutto o niente", async () => {
    await users.createUser(admin, { username: "m.rossi", displayName: "Mario Rossi", email: "m@s.it", role: "TEACHER" });
    const csv = "username;nome;email;ruolo\nm.rossi;Mario Rossi;;docente\nl.bianchi;Laura Bianchi;;staff\ng.verdi;Giulia Verdi";
    const preview = await users.previewUsersImport(csv);
    expect(preview.toCreate.map((u) => u.username)).toEqual(["l.bianchi", "g.verdi"]);
    expect(preview.skipped).toEqual(["m.rossi"]);

    const result = await users.importUsers(admin, csv);
    expect(result.created.map((u) => u.username)).toEqual(["l.bianchi", "g.verdi"]);
    expect(await prisma.user.findUniqueOrThrow({ where: { username: "l.bianchi" } })).toMatchObject({ role: "STAFF", mustChangePassword: true });

    // Un'email già usata blocca tutto l'import.
    const clash = await errorOf(users.importUsers(admin, "a.nuovo;Nuovo;;docente\nb.nuovo;Altro;m@s.it;docente"));
    expect(clash.messages).toEqual(["Riga 2: email m@s.it già usata da un altro utente"]);
    expect(await prisma.user.findUnique({ where: { username: "a.nuovo" } })).toBeNull();
  });

  it("solo l'admin gestisce gli utenti", async () => {
    const staff = { id: admin.id, role: "STAFF" as const };
    expect((await errorOf(users.createUser(staff, { username: "x.y", displayName: "X", email: null, role: "ADMIN" }))).code).toBe("FORBIDDEN");
  });
});

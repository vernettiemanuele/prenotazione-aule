// Gestione degli utenti dall'area admin (SPEC §6.7): creazione, modifica, disattivazione,
// reset della password, import CSV. Le password temporanee sono restituite una sola volta.
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { generateTemporaryPassword, hashPassword } from "@/lib/auth/password";
import { BookingError, isUniqueConstraintError } from "@/lib/booking/errors";
import type { Role } from "@/lib/generated/prisma/enums";
import { EMAIL_RE, parseUsersCsv, USERNAME_RE } from "@/lib/users/import-csv";
import type { Actor } from "./booking-service";

export type UserInput = { username: string; displayName: string; email: string | null; role: Role };
export type UserUpdate = { displayName: string; email: string | null; role: Role; active: boolean };

function requireAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new BookingError("FORBIDDEN", ["Solo l'amministratore gestisce gli utenti."]);
}

function validate(input: { displayName: string; email: string | null; username?: string }) {
  const errors: string[] = [];
  if (input.username !== undefined && !USERNAME_RE.test(input.username)) {
    errors.push("Username non valido: lettere minuscole, numeri, punto o trattino (2–40 caratteri).");
  }
  if (!input.displayName.trim()) errors.push("Indica nome e cognome.");
  if (input.email && !EMAIL_RE.test(input.email)) errors.push("Email non valida.");
  if (errors.length) throw new BookingError("VALIDATION", errors);
}

function duplicateError(error: unknown): never {
  if (isUniqueConstraintError(error)) throw new BookingError("CONFLICT", ["Username o email già usati da un altro utente."]);
  throw error;
}

export function listUsers(filters: { q?: string; role?: Role; active?: boolean }) {
  const q = filters.q?.trim();
  return prisma.user.findMany({
    where: {
      ...(filters.role ? { role: filters.role } : {}),
      ...(filters.active !== undefined ? { active: filters.active } : {}),
      ...(q ? { OR: [{ displayName: { contains: q } }, { username: { contains: q.toLowerCase() } }, { email: { contains: q.toLowerCase() } }] } : {}),
    },
    orderBy: [{ active: "desc" }, { displayName: "asc" }],
    select: { id: true, username: true, displayName: true, email: true, role: true, active: true, mustChangePassword: true },
  });
}

/** Crea un utente con password temporanea (da cambiare al primo accesso). */
export async function createUser(actor: Actor, input: UserInput) {
  requireAdmin(actor);
  const data = { ...input, username: input.username.trim().toLowerCase(), email: input.email?.trim().toLowerCase() || null };
  validate(data);
  const password = generateTemporaryPassword();
  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { ...data, displayName: data.displayName.trim(), passwordHash: await hashPassword(password), mustChangePassword: true },
      });
      await writeAuditLog(
        { userId: actor.id, action: "USER_CREATED", entityType: "User", entityId: created.id, details: { username: created.username, role: created.role } },
        tx,
      );
      return created;
    });
    return { id: user.id, password };
  } catch (error) {
    duplicateError(error);
  }
}

/** Modifica nome, email, ruolo e stato. L'admin non può togliersi i permessi né restare senza admin. */
export async function updateUser(actor: Actor, id: string, input: UserUpdate) {
  requireAdmin(actor);
  const email = input.email?.trim().toLowerCase() || null;
  validate({ displayName: input.displayName, email });
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new BookingError("NOT_FOUND", ["Utente non trovato."]);

  if (id === actor.id && (input.role !== "ADMIN" || !input.active)) {
    throw new BookingError("VALIDATION", ["Non puoi togliere a te stesso il ruolo di amministratore né disattivarti."]);
  }
  const losesAdmin = user.role === "ADMIN" && user.active && (input.role !== "ADMIN" || !input.active);
  if (losesAdmin && (await prisma.user.count({ where: { role: "ADMIN", active: true } })) <= 1) {
    throw new BookingError("VALIDATION", ["Deve restare almeno un amministratore attivo."]);
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { displayName: input.displayName.trim(), email, role: input.role, active: input.active } });
      await writeAuditLog(
        {
          userId: actor.id,
          action: "USER_UPDATED",
          entityType: "User",
          entityId: id,
          details: {
            username: user.username,
            before: { displayName: user.displayName, email: user.email, role: user.role, active: user.active },
            after: { displayName: input.displayName.trim(), email, role: input.role, active: input.active },
          },
        },
        tx,
      );
    });
  } catch (error) {
    duplicateError(error);
  }
}

/** Nuova password temporanea; al prossimo accesso andrà cambiata. */
export async function resetPassword(actor: Actor, id: string) {
  requireAdmin(actor);
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new BookingError("NOT_FOUND", ["Utente non trovato."]);
  const password = generateTemporaryPassword();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true } });
    // Sblocca eventuali tentativi falliti: l'utente deve poter entrare subito con la nuova password.
    await tx.loginAttempt.deleteMany({ where: { username: user.username } });
    await writeAuditLog({ userId: actor.id, action: "PASSWORD_RESET", entityType: "User", entityId: id, details: { username: user.username } }, tx);
  });
  return { password };
}

/** Anteprima dell'import CSV: righe valide, già presenti (saltate) ed errori. */
export async function previewUsersImport(text: string) {
  const { users, errors } = parseUsersCsv(text);
  const existing = await prisma.user.findMany({
    where: { OR: [{ username: { in: users.map((u) => u.username) } }, { email: { in: users.flatMap((u) => (u.email ? [u.email] : [])) } }] },
    select: { username: true, email: true },
  });
  const usernames = new Set(existing.map((u) => u.username));
  const emails = new Set(existing.map((u) => u.email));
  const toCreate = users.filter((u) => !usernames.has(u.username));
  const emailClash = toCreate.filter((u) => u.email && emails.has(u.email));
  return {
    toCreate: toCreate.filter((u) => !emailClash.includes(u)),
    skipped: users.filter((u) => usernames.has(u.username)).map((u) => u.username),
    errors: [...errors, ...emailClash.map((u) => ({ line: u.line, message: `email ${u.email} già usata da un altro utente` }))].sort(
      (a, b) => a.line - b.line,
    ),
  };
}

/** Crea gli utenti nuovi del CSV (tutto o niente). Restituisce le password temporanee. */
export async function importUsers(actor: Actor, text: string) {
  requireAdmin(actor);
  const preview = await previewUsersImport(text);
  if (preview.errors.length) throw new BookingError("VALIDATION", preview.errors.map((e) => `Riga ${e.line}: ${e.message}`));
  // In sequenza: argon2id usa circa 19 MB per hash, in parallelo su centinaia di righe sarebbe troppo.
  const created: (typeof preview.toCreate[number] & { password: string; passwordHash: string })[] = [];
  for (const u of preview.toCreate) {
    const password = generateTemporaryPassword();
    created.push({ ...u, password, passwordHash: await hashPassword(password) });
  }
  try {
    await prisma.$transaction(async (tx) => {
      for (const u of created) {
        await tx.user.create({
          data: { username: u.username, displayName: u.displayName, email: u.email, role: u.role, passwordHash: u.passwordHash, mustChangePassword: true },
        });
      }
      await writeAuditLog(
        { userId: actor.id, action: "USER_CREATED", entityType: "User", entityId: "import", details: { created: created.map((u) => u.username), skipped: preview.skipped } },
        tx,
      );
    }, { timeout: 120_000 });
  } catch (error) {
    duplicateError(error);
  }
  return { created: created.map((u) => ({ username: u.username, displayName: u.displayName, password: u.password })), skipped: preview.skipped };
}

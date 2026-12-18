// CSV degli utenti (SPEC §6.7): username;nome;email;ruolo. Funzione pura.
import type { Role } from "@/lib/generated/prisma/enums";

export type ParsedUser = { line: number; username: string; displayName: string; email: string | null; role: Role };
export type UserCsvError = { line: number; message: string };

export const ROLES: Record<string, Role> = {
  docente: "TEACHER",
  teacher: "TEACHER",
  staff: "STAFF",
  segreteria: "STAFF",
  admin: "ADMIN",
  amministratore: "ADMIN",
};

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{1,39}$/;
export const EMAIL_RE = /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/;

/** Ruolo vuoto = docente. Username in minuscolo; email facoltativa. */
export function parseUsersCsv(text: string) {
  const users: ParsedUser[] = [];
  const errors: UserCsvError[] = [];
  const seenUsernames = new Map<string, number>();
  const seenEmails = new Map<string, number>();

  text
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .forEach((raw, index) => {
      const line = index + 1;
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const fields = trimmed.split(trimmed.includes(";") ? ";" : ",").map((f) => f.trim());
      if (fields[0].toLowerCase() === "username") return;
      if (fields.length < 2 || fields.length > 4) {
        errors.push({ line, message: `servono da 2 a 4 campi (username;nome;email;ruolo), trovati ${fields.length}` });
        return;
      }
      const [usernameRaw, displayName, emailRaw = "", roleRaw = ""] = fields;
      const username = usernameRaw.toLowerCase();
      const email = emailRaw.toLowerCase() || null;
      const role = roleRaw ? ROLES[roleRaw.toLowerCase()] : "TEACHER";
      const problems: string[] = [];
      if (!USERNAME_RE.test(username)) problems.push(`username "${usernameRaw}" non valido (lettere minuscole, numeri, punto, trattino)`);
      if (!displayName) problems.push("nome mancante");
      if (email && !EMAIL_RE.test(email)) problems.push(`email "${emailRaw}" non valida`);
      if (!role) problems.push(`ruolo "${roleRaw}" non valido (docente, staff, admin)`);
      const previous = seenUsernames.get(username);
      if (previous) problems.push(`username già presente alla riga ${previous}`);
      const previousEmail = email ? seenEmails.get(email) : undefined;
      if (previousEmail) problems.push(`email già presente alla riga ${previousEmail}`);
      if (problems.length > 0) {
        errors.push({ line, message: problems.join("; ") });
        return;
      }
      seenUsernames.set(username, line);
      if (email) seenEmails.set(email, line);
      users.push({ line, username, displayName: displayName.replace(/\s+/g, " "), email, role });
    });

  return { users, errors };
}

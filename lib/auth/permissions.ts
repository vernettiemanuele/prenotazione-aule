// Regole di autorizzazione (SPEC §4). Funzioni pure: vanno sempre applicate lato server.
import type { BookingPolicy, Role } from "@/lib/generated/prisma/enums";

const ROLE_RANK: Record<Role, number> = {
  TEACHER: 0,
  STAFF: 1,
  ADMIN: 2,
};

export const ROLE_LABELS: Record<Role, string> = {
  TEACHER: "Docente",
  STAFF: "Staff",
  ADMIN: "Amministratore",
};

/** Vero se `role` ha almeno i permessi di `minimum` (TEACHER < STAFF < ADMIN). */
export function hasRole(role: Role, minimum: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

/** Pagine /admin. */
export function canAccessAdmin(role: Role): boolean {
  return hasRole(role, "ADMIN");
}

/** Approvazioni, orario curricolare, prenotazioni per conto di altri, aule riservate. */
export function isStaffOrAdmin(role: Role): boolean {
  return hasRole(role, "STAFF");
}

/** Politica dell'aula: le aule STAFF_ONLY (es. aula magna) sono riservate a staff e admin. */
export function canBookRoomWithPolicy(role: Role, policy: BookingPolicy): boolean {
  return policy === "ALL" || isStaffOrAdmin(role);
}

/** Annullare o modificare una prenotazione: il proprietario, oppure staff e admin. */
export function canManageBooking(actor: { id: string; role: Role }, booking: { ownerId: string }): boolean {
  return booking.ownerId === actor.id || isStaffOrAdmin(actor.role);
}

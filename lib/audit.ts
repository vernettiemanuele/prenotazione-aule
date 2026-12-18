import "server-only";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

export type AuditAction =
  | "LOGIN_FAILED"
  | "LOGIN_BLOCKED"
  | "PASSWORD_CHANGED"
  | "BOOKING_CREATED"
  | "BOOKING_CANCELLED"
  | "BOOKING_APPROVED"
  | "BOOKING_REJECTED"
  | "SERIES_CREATED"
  | "LESSONS_IMPORTED"
  | "LESSONS_UPDATED"
  | "CLASS_UPDATED"
  | "ROOM_UPDATED"
  | "CLOSURE_CREATED"
  | "USER_CREATED"
  | "USER_UPDATED"
  | "PASSWORD_RESET"
  | "ROOM_CREATED"
  | "BUILDING_UPDATED"
  | "DISCIPLINE_UPDATED"
  | "SETTINGS_UPDATED"
  | "TIME_SLOT_UPDATED"
  | "CLOSURE_DELETED"
  | "WEEKLY_LIMIT_UPDATED";

/** Etichette italiane delle azioni, per il registro attività. */
export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  LOGIN_FAILED: "Accesso non riuscito",
  LOGIN_BLOCKED: "Accesso bloccato",
  PASSWORD_CHANGED: "Password cambiata",
  BOOKING_CREATED: "Prenotazione creata",
  BOOKING_CANCELLED: "Prenotazione annullata",
  BOOKING_APPROVED: "Richiesta approvata",
  BOOKING_REJECTED: "Richiesta rifiutata",
  SERIES_CREATED: "Prenotazione ricorrente creata",
  LESSONS_IMPORTED: "Orario importato",
  LESSONS_UPDATED: "Orario modificato",
  CLASS_UPDATED: "Classe modificata",
  ROOM_UPDATED: "Aula modificata",
  CLOSURE_CREATED: "Chiusura aggiunta",
  USER_CREATED: "Utente creato",
  USER_UPDATED: "Utente modificato",
  PASSWORD_RESET: "Password reimpostata",
  ROOM_CREATED: "Aula creata",
  BUILDING_UPDATED: "Edifici e piani modificati",
  DISCIPLINE_UPDATED: "Discipline modificate",
  SETTINGS_UPDATED: "Impostazioni dell'anno modificate",
  TIME_SLOT_UPDATED: "Fascia oraria modificata",
  CLOSURE_DELETED: "Chiusura eliminata",
  WEEKLY_LIMIT_UPDATED: "Limiti settimanali modificati",
};

type AuditEntry = {
  userId?: string | null;
  action: AuditAction;
  entityType?: string;
  entityId?: string;
  /** Mai password, hash o altri segreti. */
  details?: Prisma.InputJsonValue;
};

export async function writeAuditLog(entry: AuditEntry, db: Pick<typeof prisma, "auditLog"> = prisma) {
  await db.auditLog.create({
    data: {
      userId: entry.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      details: entry.details,
    },
  });
}

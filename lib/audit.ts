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

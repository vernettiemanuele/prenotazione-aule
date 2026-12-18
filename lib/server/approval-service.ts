// Approvazioni e limiti (SPEC §6.2, §6.5): limite settimanale letto dal DB, scadenza delle
// richieste, elenco delle richieste in attesa e decisione (approva / rifiuta).
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { isStaffOrAdmin } from "@/lib/auth/permissions";
import { addDays } from "@/lib/booking/calendar";
import { BookingError } from "@/lib/booking/errors";
import { EXPIRED_REASON, hoursByWeek, isRequestExpired, weekStart, weeksOverLimit } from "@/lib/booking/limits";
import type { RoomType } from "@/lib/generated/prisma/enums";
import { todayInRome } from "@/lib/dates";
import type { Actor } from "./booking-service";

type Db = Pick<typeof prisma, "booking" | "weeklyLimit">;

const OCCUPYING = ["ACTIVE", "PENDING"] as const;

/**
 * Settimane in cui il docente supererebbe il limite per quel tipo di aula, contando le sue
 * prenotazioni attive e in attesa (non le lezioni). Vuoto se non c'è limite o se chi prenota
 * è staff o admin.
 */
export async function weeksOverLimitFor(
  db: Db,
  params: { actor: Actor; ownerId: string; roomType: RoomType; dates: string[]; hoursPerDate: number },
): Promise<string[]> {
  if (isStaffOrAdmin(params.actor.role) || params.dates.length === 0) return [];
  const limit = await db.weeklyLimit.findUnique({ where: { roomType: params.roomType } });
  if (limit?.maxHoursPerWeek === null || limit?.maxHoursPerWeek === undefined) return [];

  const sorted = [...params.dates].sort();
  const rows = await db.booking.findMany({
    where: {
      ownerId: params.ownerId,
      kind: "BOOKING",
      status: { in: [...OCCUPYING] },
      room: { type: params.roomType },
      date: { gte: weekStart(sorted[0]), lte: addDays(weekStart(sorted[sorted.length - 1]), 6) },
    },
    select: { date: true },
  });
  const existing = hoursByWeek(rows.map((r) => r.date));
  return weeksOverLimit(limit.maxHoursPerWeek, existing, hoursByWeek(params.dates, params.hoursPerDate));
}

/**
 * Le richieste non approvate entro l'inizio della fascia decadono (SPEC §6.5): diventano
 * REJECTED con motivo "Scaduta". Calcolato alla lettura delle pagine che le mostrano; una
 * serie senza più date in attesa decade anch'essa.
 */
export async function expireStaleRequests(now: Date = new Date()) {
  const candidates = await prisma.booking.findMany({
    where: { status: "PENDING", date: { lte: todayInRome(now) } },
    select: { id: true, date: true, seriesId: true, timeSlot: { select: { startTime: true } } },
  });
  const expired = candidates.filter((r) => isRequestExpired(r.date, r.timeSlot.startTime, now));
  if (expired.length === 0) return 0;

  const seriesIds = [...new Set(expired.map((r) => r.seriesId).filter((id): id is string => Boolean(id)))];
  await prisma.$transaction(async (tx) => {
    await tx.booking.updateMany({
      where: { id: { in: expired.map((r) => r.id) }, status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: EXPIRED_REASON },
    });
    if (seriesIds.length > 0) {
      await tx.bookingSeries.updateMany({
        where: { id: { in: seriesIds }, status: "PENDING", bookings: { none: { status: "PENDING" } } },
        data: { status: "REJECTED", rejectionReason: EXPIRED_REASON },
      });
    }
    await writeAuditLog(
      { action: "BOOKING_REJECTED", entityType: "Booking", details: { expired: expired.length, reason: EXPIRED_REASON } },
      tx,
    );
  });
  return expired.length;
}

const requestInclude = {
  room: { select: { code: true, name: true, type: true, requiresApproval: true } },
  timeSlot: { select: { id: true, order: true, label: true, startTime: true, endTime: true } },
  owner: { select: { id: true, displayName: true } },
  createdBy: { select: { id: true, displayName: true } },
  schoolClass: { select: { name: true } },
  series: { select: { id: true, weekday: true, startDate: true, endDate: true } },
} as const;

type RequestRow = Awaited<ReturnType<typeof loadPendingRows>>[number];

function loadPendingRows() {
  return prisma.booking.findMany({
    where: { status: "PENDING", kind: "BOOKING" },
    include: requestInclude,
    orderBy: [{ date: "asc" }, { timeSlot: { order: "asc" } }],
  });
}

/** Chiave di una richiesta: la serie intera, oppure le ore prenotate insieme. */
function requestKey(row: { id: string; batchId: string | null; seriesId: string | null }) {
  return row.seriesId ? `serie:${row.seriesId}` : `ore:${row.batchId ?? row.id}`;
}

export type PendingRequest = {
  key: string;
  isSeries: boolean;
  room: RequestRow["room"];
  owner: RequestRow["owner"];
  createdBy: RequestRow["createdBy"];
  className: string | null;
  purpose: string | null;
  createdAt: Date;
  /** Fasce della richiesta, in ordine. */
  slots: RequestRow["timeSlot"][];
  /** Date ancora in attesa (una sola per le prenotazioni singole). */
  dates: string[];
  series: RequestRow["series"];
  reason: "APPROVAL" | "WEEKLY_LIMIT";
};

/** Richieste in attesa raggruppate (prima quelle più vicine), dopo aver fatto decadere le scadute. */
export async function getPendingRequests(now: Date = new Date()): Promise<PendingRequest[]> {
  await expireStaleRequests(now);
  const rows = await loadPendingRows();
  const groups = new Map<string, RequestRow[]>();
  for (const row of rows) {
    const key = requestKey(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.entries()].map(([key, group]) => {
    const first = group[0];
    const slots = [...new Map(group.map((r) => [r.timeSlot.id, r.timeSlot])).values()].sort((a, b) => a.order - b.order);
    return {
      key,
      isSeries: Boolean(first.seriesId),
      room: first.room,
      owner: first.owner,
      createdBy: first.createdBy,
      className: first.schoolClass?.name ?? first.classNote,
      purpose: first.purpose,
      createdAt: first.createdAt,
      slots,
      dates: [...new Set(group.map((r) => r.date))],
      series: first.series,
      // Un'aula senza approvazione obbligatoria è in attesa solo per il limite settimanale.
      reason: first.room.requiresApproval ? "APPROVAL" : "WEEKLY_LIMIT",
    };
  });
}

/** Numero di richieste in attesa, per il contatore nel menu (le scadute non contano). */
export async function countPendingRequests(now: Date = new Date()) {
  const rows = await prisma.booking.findMany({
    where: { status: "PENDING", kind: "BOOKING", date: { gte: todayInRome(now) } },
    select: { id: true, batchId: true, seriesId: true, date: true, timeSlot: { select: { startTime: true } } },
  });
  return new Set(rows.filter((r) => !isRequestExpired(r.date, r.timeSlot.startTime, now)).map(requestKey)).size;
}

/**
 * Approva o rifiuta una richiesta intera: tutte le date ancora in attesa di una serie, oppure
 * le ore prenotate insieme. Solo staff e admin; il rifiuto richiede un motivo.
 */
export async function decideRequest(
  actor: Actor,
  params: { key: string; decision: "approve" | "reject"; reason?: string | null },
  now: Date = new Date(),
) {
  if (!isStaffOrAdmin(actor.role)) throw new BookingError("FORBIDDEN", ["Solo staff e admin approvano le richieste."]);
  const reason = params.reason?.trim() || null;
  if (params.decision === "reject" && !reason) {
    throw new BookingError("VALIDATION", ["Indica il motivo del rifiuto: sarà visibile al docente."]);
  }

  await expireStaleRequests(now);
  const [kind, id] = params.key.split(":");
  if (!id || (kind !== "serie" && kind !== "ore")) throw new BookingError("NOT_FOUND", ["Richiesta non valida."]);
  const where =
    kind === "serie"
      ? { seriesId: id, status: "PENDING" as const }
      : { OR: [{ batchId: id }, { id }], seriesId: null, status: "PENDING" as const };

  const rows = await prisma.booking.findMany({ where, select: { id: true, ownerId: true, date: true, room: { select: { code: true } } } });
  if (rows.length === 0) {
    throw new BookingError("NOT_FOUND", ["La richiesta non è più in attesa: è stata ritirata, decisa da altri o è scaduta."]);
  }

  const approve = params.decision === "approve";
  await prisma.$transaction(async (tx) => {
    const ids = rows.map((r) => r.id);
    await tx.booking.updateMany({
      where: { id: { in: ids }, status: "PENDING" },
      data: approve
        ? { status: "ACTIVE", approvedById: actor.id, approvedAt: now }
        : { status: "REJECTED", rejectionReason: reason },
    });
    if (kind === "serie") {
      await tx.bookingSeries.update({
        where: { id },
        data: approve
          ? { status: "ACTIVE", approvedById: actor.id, approvedAt: now }
          : { status: "REJECTED", rejectionReason: reason },
      });
    }
    await writeAuditLog(
      {
        userId: actor.id,
        action: approve ? "BOOKING_APPROVED" : "BOOKING_REJECTED",
        entityType: kind === "serie" ? "BookingSeries" : "Booking",
        entityId: id,
        details: { roomCode: rows[0].room.code, ownerId: rows[0].ownerId, rows: ids.length, reason },
      },
      tx,
    );
  });
  return { decided: rows.length };
}

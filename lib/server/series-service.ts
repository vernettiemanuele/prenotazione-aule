// Prenotazioni ricorrenti (SPEC §6.2, §6.4): riepilogo dei conflitti, creazione delle sole
// occorrenze libere in un'unica transazione, annullamenti parziali della serie.
import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { canManageBooking, isStaffOrAdmin } from "@/lib/auth/permissions";
import { isoWeekday } from "@/lib/booking/calendar";
import { BookingError, isUniqueConstraintError } from "@/lib/booking/errors";
import { pendingReason, type PendingReason } from "@/lib/booking/rules";
import { weeksOverLimitFor } from "./approval-service";
import {
  classifyDates,
  occupancyKey,
  planSeries,
  seriesCancellation,
  validateSeries,
  type CancelMode,
  type SkippedDate,
} from "@/lib/booking/series";
import { checkClass, loadBookingBasics, resolveOwner, type Actor, type NewSingleBooking } from "./booking-service";

import type { RoomType } from "@/lib/generated/prisma/enums";

export type NewSeries = NewSingleBooking & { endDate: string };

type Db = Pick<typeof prisma, "booking">;

const OCCUPYING = ["ACTIVE", "PENDING"] as const;

function describeOccupant(b: {
  kind: string;
  status: string;
  owner: { displayName: string };
  schoolClass: { name: string } | null;
  classNote: string | null;
}) {
  const who = b.owner.displayName;
  const lessonClass = b.schoolClass?.name ?? b.classNote;
  if (b.kind === "LESSON") return `lezione${lessonClass ? ` ${lessonClass}` : ""} (${who})`;
  if (b.status === "PENDING") return `richiesta in attesa di ${who}`;
  return `prenotata da ${who}`;
}

/** Occupazione dell'aula nelle fasce scelte, sull'intero periodo della serie. */
async function loadOccupancy(db: Db, roomId: string, slotIds: string[], startDate: string, endDate: string) {
  const rows = await db.booking.findMany({
    where: {
      roomId,
      timeSlotId: { in: slotIds },
      date: { gte: startDate, lte: endDate },
      status: { in: [...OCCUPYING] },
    },
    select: {
      date: true,
      timeSlotId: true,
      kind: true,
      status: true,
      classNote: true,
      owner: { select: { displayName: true } },
      schoolClass: { select: { name: true } },
    },
  });
  return new Map(rows.map((r) => [occupancyKey(r.date, r.timeSlotId), describeOccupant(r)]));
}

async function prepareSeries(actor: Actor, input: NewSeries, now: Date) {
  const ownerId = await resolveOwner(actor, input.ownerId);
  const basics = await loadBookingBasics(input);
  const { room, settings, selectedSlots, daySlots } = basics;

  const violations = validateSeries({
    now,
    date: input.date,
    endDate: input.endDate,
    selectedSlots,
    daySlots,
    room,
    actorRole: actor.role,
    settings,
  });
  if (violations.length > 0) throw new BookingError("VALIDATION", violations.map((v) => v.message));
  await checkClass(input.classId);

  const closures = await prisma.closureDay.findMany({
    where: { endDate: { gte: input.date }, startDate: { lte: input.endDate } },
  });
  const plan = planSeries({ startDate: input.date, endDate: input.endDate, slots: selectedSlots, closures });
  const slotIds = selectedSlots.sort((a, b) => a.order - b.order).map((s) => s.id);
  return { ownerId, room, selectedSlots, slotIds, plan };
}

/** Stato della serie: in attesa se l'aula lo richiede o se una settimana supera il limite. */
async function seriesStatus(
  db: Parameters<typeof weeksOverLimitFor>[0],
  actor: Actor,
  params: { ownerId: string; room: { type: RoomType; requiresApproval: boolean }; dates: string[]; hoursPerDate: number },
) {
  const overLimitWeeks = await weeksOverLimitFor(db, {
    actor,
    ownerId: params.ownerId,
    roomType: params.room.type,
    dates: params.dates,
    hoursPerDate: params.hoursPerDate,
  });
  const reason = pendingReason(params.room, actor.role, overLimitWeeks.length > 0);
  return { status: reason ? ("PENDING" as const) : ("ACTIVE" as const), pendingReason: reason, overLimitWeeks };
}

export type SeriesPreview = {
  weekday: number;
  startDate: string;
  endDate: string;
  total: number;
  free: string[];
  conflicts: { date: string; description: string }[];
  skipped: SkippedDate[];
  status: "ACTIVE" | "PENDING";
  pendingReason: PendingReason | null;
  /** Lunedì delle settimane che superano il limite settimanale. */
  overLimitWeeks: string[];
};

/** Riepilogo prima della conferma: "18 occorrenze, 16 libere, 2 in conflitto" + date saltate. */
export async function previewSeries(actor: Actor, input: NewSeries, now: Date = new Date()): Promise<SeriesPreview> {
  const { ownerId, room, slotIds, selectedSlots, plan } = await prepareSeries(actor, input, now);
  const occupied = await loadOccupancy(prisma, room.id, slotIds, input.date, input.endDate);
  const { free, conflicts } = classifyDates(plan.dates, slotIds, occupied);
  const decision = await seriesStatus(prisma, actor, { ownerId, room, dates: free, hoursPerDate: slotIds.length });
  const label = (slotId: string) => selectedSlots.find((s) => s.id === slotId)?.label ?? "";
  return {
    weekday: isoWeekday(input.date),
    startDate: input.date,
    endDate: input.endDate,
    total: plan.dates.length,
    free,
    conflicts: conflicts.map((c) => ({
      date: c.date,
      description: c.items.map((i) => `${label(i.slotId)}: ${i.occupant}`).join("; "),
    })),
    skipped: plan.skipped,
    ...decision,
  };
}

/**
 * Crea la serie con le sole occorrenze libere. L'occupazione è riletta dentro la transazione:
 * se nel frattempo qualcuno ha occupato un'altra data, quella viene saltata.
 */
export async function createSeries(actor: Actor, input: NewSeries, now: Date = new Date()) {
  const { ownerId, room, slotIds, plan } = await prepareSeries(actor, input, now);

  try {
    return await prisma.$transaction(async (tx) => {
      const occupied = await loadOccupancy(tx, room.id, slotIds, input.date, input.endDate);
      const { free, conflicts } = classifyDates(plan.dates, slotIds, occupied);
      if (free.length === 0) {
        throw new BookingError("CONFLICT", ["Nessuna data libera: la serie non è stata creata."]);
      }
      const { status, pendingReason: reason } = await seriesStatus(tx, actor, {
        ownerId,
        room,
        dates: free,
        hoursPerDate: slotIds.length,
      });

      const series = await tx.bookingSeries.create({
        data: {
          kind: "BOOKING",
          roomId: room.id,
          ownerId,
          createdById: actor.id,
          weekday: isoWeekday(input.date),
          startDate: input.date,
          endDate: input.endDate,
          classId: input.classId || null,
          classNote: input.classId ? null : input.classNote || null,
          purpose: input.purpose || null,
          status,
          timeSlots: { connect: slotIds.map((id) => ({ id })) },
        },
      });

      // Ogni data ha il proprio batchId: nello storico un'occorrenza appare come una prenotazione.
      await tx.booking.createMany({
        data: free.flatMap((date) => {
          const batchId = randomUUID();
          return slotIds.map((timeSlotId) => ({
            kind: "BOOKING" as const,
            roomId: room.id,
            timeSlotId,
            date,
            ownerId,
            createdById: actor.id,
            seriesId: series.id,
            batchId,
            classId: series.classId,
            classNote: series.classNote,
            purpose: series.purpose,
            status,
          }));
        }),
      });

      await writeAuditLog(
        {
          userId: actor.id,
          action: "SERIES_CREATED",
          entityType: "BookingSeries",
          entityId: series.id,
          details: {
            roomCode: room.code,
            startDate: input.date,
            endDate: input.endDate,
            created: free.length,
            conflicts: conflicts.map((c) => c.date),
            skipped: plan.skipped.map((s) => s.date),
            ownerId,
            status,
          },
        },
        tx,
      );
      return { seriesId: series.id, created: free.length, conflicts: conflicts.length, status, pendingReason: reason };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new BookingError("CONFLICT", ["Qualcuno ha appena prenotato una di queste date. Riprova: il riepilogo verrà aggiornato."]);
    }
    throw error;
  }
}

/** Annulla una serie: solo un'occorrenza, da una data in poi, oppure tutte le occorrenze future. */
export async function cancelSeries(
  actor: Actor,
  params: { seriesId: string; mode: CancelMode; pivotDate?: string; reason?: string | null },
  now: Date = new Date(),
) {
  const series = await prisma.bookingSeries.findUnique({
    where: { id: params.seriesId },
    include: { room: { select: { code: true } } },
  });
  if (!series) throw new BookingError("NOT_FOUND", ["Serie non trovata."]);
  if (!canManageBooking(actor, series)) {
    throw new BookingError("FORBIDDEN", ["Non puoi annullare la prenotazione di un altro docente."]);
  }
  if (series.kind === "LESSON" && !isStaffOrAdmin(actor.role)) {
    throw new BookingError("FORBIDDEN", ["Le lezioni dell'orario si modificano solo dalla segreteria."]);
  }
  const reason = params.reason?.trim() || null;
  if (series.ownerId !== actor.id && !reason) {
    throw new BookingError("VALIDATION", ["Indica il motivo dell'annullamento: sarà visibile al docente."]);
  }
  if (params.mode !== "all" && !params.pivotDate) throw new BookingError("VALIDATION", ["Data mancante."]);

  const rows = await prisma.booking.findMany({
    where: { seriesId: series.id },
    select: { id: true, date: true, status: true, timeSlot: { select: { startTime: true } } },
  });
  const plan = seriesCancellation({
    rows,
    mode: params.mode,
    pivotDate: params.pivotDate ?? series.startDate,
    seriesStartDate: series.startDate,
    seriesEndDate: series.endDate,
    now,
  });
  if (plan.ids.length === 0) {
    throw new BookingError("NOT_CANCELLABLE", ["Non ci sono occorrenze future da annullare."]);
  }

  await prisma.$transaction(async (tx) => {
    await tx.booking.updateMany({
      where: { id: { in: plan.ids }, status: { in: [...OCCUPYING] } },
      data: { status: "CANCELLED", cancelledAt: now, cancelledById: actor.id, cancellationReason: reason },
    });
    if (plan.newEndDate || plan.seriesCancelled) {
      await tx.bookingSeries.update({
        where: { id: series.id },
        data: {
          ...(plan.newEndDate ? { endDate: plan.newEndDate } : {}),
          ...(plan.seriesCancelled ? { status: "CANCELLED" as const } : {}),
        },
      });
    }
    await writeAuditLog(
      {
        userId: actor.id,
        action: "BOOKING_CANCELLED",
        entityType: "BookingSeries",
        entityId: series.id,
        details: {
          roomCode: series.room.code,
          mode: params.mode,
          pivotDate: params.pivotDate ?? null,
          rows: plan.ids.length,
          ownerId: series.ownerId,
          reason,
        },
      },
      tx,
    );
  });
  return { cancelled: plan.ids.length };
}

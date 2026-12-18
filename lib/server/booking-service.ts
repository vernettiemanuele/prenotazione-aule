// Operazioni sulle prenotazioni (SPEC §6.2, §6.4): validazione con le regole pure di rules.ts,
// scrittura in un'unica transazione, AuditLog. L'indice univoco parziale del DB resta
// la garanzia finale contro le doppie prenotazioni.
import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { canManageBooking, isStaffOrAdmin } from "@/lib/auth/permissions";
import type { Role } from "@/lib/generated/prisma/enums";
import { slotsForDate } from "@/lib/booking/calendar";
import { loadClosureOn, loadSettings, loadTimeSlots } from "./calendar-data";
import { BookingError, isUniqueConstraintError } from "@/lib/booking/errors";
import { formatSlotRange } from "@/lib/booking/grouping";
import { canCancelSlot, pendingReason, validateSingleBooking, type PendingReason } from "@/lib/booking/rules";
import { weeksOverLimitFor } from "./approval-service";

export type Actor = { id: string; role: Role };

export type NewSingleBooking = {
  roomId: string;
  date: string;
  timeSlotIds: string[];
  classId?: string | null;
  classNote?: string | null;
  purpose?: string | null;
  /** Solo staff e admin: prenotazione per conto di un docente. */
  ownerId?: string | null;
};

const OCCUPYING = ["ACTIVE", "PENDING"] as const;

/** Proprietario effettivo: l'utente stesso oppure, solo per staff e admin, un docente attivo. */
export async function resolveOwner(actor: Actor, ownerId?: string | null): Promise<string> {
  const id = ownerId || actor.id;
  if (id === actor.id) return id;
  if (!isStaffOrAdmin(actor.role)) throw new BookingError("FORBIDDEN", ["Non puoi prenotare per conto di altri."]);
  const owner = await prisma.user.findUnique({ where: { id }, select: { active: true } });
  if (!owner?.active) throw new BookingError("VALIDATION", ["Il docente indicato non esiste o non è attivo."]);
  return id;
}

export async function checkClass(classId?: string | null) {
  if (!classId) return;
  const schoolClass = await prisma.schoolClass.findUnique({ where: { id: classId }, select: { active: true } });
  if (!schoolClass?.active) throw new BookingError("VALIDATION", ["Classe non valida."]);
}

/** Aula, impostazioni e fasce (quelle scelte e quelle del giorno) per una nuova prenotazione. */
export async function loadBookingBasics(input: { roomId: string; date: string; timeSlotIds: string[] }) {
  const [room, settings, allSlots] = await Promise.all([
    prisma.room.findUnique({ where: { id: input.roomId } }),
    loadSettings(),
    loadTimeSlots(),
  ]);
  if (!room) throw new BookingError("NOT_FOUND", ["Aula non trovata."]);
  const uniqueIds = [...new Set(input.timeSlotIds)];
  const selectedSlots = allSlots.filter((s) => uniqueIds.includes(s.id));
  if (selectedSlots.length !== uniqueIds.length) throw new BookingError("VALIDATION", ["Ora non valida."]);
  return { room, settings, allSlots, selectedSlots, daySlots: slotsForDate(allSlots, input.date) };
}

export async function createSingleBooking(actor: Actor, input: NewSingleBooking, now: Date = new Date()) {
  const ownerId = await resolveOwner(actor, input.ownerId);
  const [{ room, settings, selectedSlots, daySlots }, closure] = await Promise.all([
    loadBookingBasics(input),
    loadClosureOn(input.date),
  ]);

  const violations = validateSingleBooking({
    now,
    date: input.date,
    selectedSlots,
    daySlots,
    room,
    actorRole: actor.role,
    settings,
    closure,
  });
  if (violations.length > 0) throw new BookingError("VALIDATION", violations.map((v) => v.message));
  await checkClass(input.classId);

  const batchId = randomUUID();
  const slotIds = selectedSlots.map((s) => s.id);
  try {
    return await prisma.$transaction(async (tx) => {
      // Limite settimanale letto nella stessa transazione della scrittura.
      const overLimit = await weeksOverLimitFor(tx, {
        actor,
        ownerId,
        roomType: room.type,
        dates: [input.date],
        hoursPerDate: selectedSlots.length,
      });
      const reason: PendingReason | null = pendingReason(room, actor.role, overLimit.length > 0);
      const status = reason ? ("PENDING" as const) : ("ACTIVE" as const);

      const taken = await tx.booking.findMany({
        where: { roomId: room.id, date: input.date, timeSlotId: { in: slotIds }, status: { in: [...OCCUPYING] } },
        include: { timeSlot: true, owner: { select: { displayName: true } } },
        orderBy: { timeSlot: { order: "asc" } },
      });
      if (taken.length > 0) throw conflictError(taken);

      await tx.booking.createMany({
        data: selectedSlots.map((slot) => ({
          kind: "BOOKING" as const,
          roomId: room.id,
          timeSlotId: slot.id,
          date: input.date,
          ownerId,
          createdById: actor.id,
          batchId,
          classId: input.classId || null,
          classNote: input.classId ? null : input.classNote || null,
          purpose: input.purpose || null,
          status,
        })),
      });

      await writeAuditLog(
        {
          userId: actor.id,
          action: "BOOKING_CREATED",
          entityType: "Booking",
          entityId: batchId,
          details: { roomCode: room.code, date: input.date, slots: selectedSlots.map((s) => s.order), ownerId, status },
        },
        tx,
      );
      return { batchId, status, pendingReason: reason };
    });
  } catch (error) {
    // Due richieste contemporanee: il controllo in transazione non basta, ci pensa l'indice univoco.
    if (isUniqueConstraintError(error)) {
      throw new BookingError("CONFLICT", ["Qualcuno ha appena prenotato una di queste ore. Ricarica la disponibilità."]);
    }
    throw error;
  }
}

function conflictError(taken: { timeSlot: { label: string }; owner: { displayName: string }; kind: string }[]) {
  const detail = taken
    .map((b) => `${b.timeSlot.label}: ${b.kind === "LESSON" ? "lezione" : "prenotata"} (${b.owner.displayName})`)
    .join("; ");
  return new BookingError("CONFLICT", [`L'aula non è più libera — ${detail}. Nessuna ora è stata prenotata.`]);
}

/**
 * Annulla le ore non ancora iniziate di una prenotazione (le righe con lo stesso batchId,
 * oppure la singola riga). Proprietario, staff o admin; per le prenotazioni altrui serve un motivo.
 */
export async function cancelBookingGroup(actor: Actor, key: string, reason?: string | null, now: Date = new Date()) {
  const rows = await prisma.booking.findMany({
    where: { OR: [{ batchId: key }, { id: key }], status: { in: [...OCCUPYING] } },
    include: { timeSlot: true, room: { select: { code: true } } },
  });
  if (rows.length === 0) throw new BookingError("NOT_FOUND", ["Prenotazione non trovata o già annullata."]);

  const { ownerId, kind } = rows[0];
  if (!canManageBooking(actor, { ownerId })) {
    throw new BookingError("FORBIDDEN", ["Non puoi annullare la prenotazione di un altro docente."]);
  }
  if (kind === "LESSON" && !isStaffOrAdmin(actor.role)) {
    throw new BookingError("FORBIDDEN", ["Le lezioni dell'orario si modificano solo dalla segreteria."]);
  }
  const trimmedReason = reason?.trim() || null;
  if (ownerId !== actor.id && !trimmedReason) {
    throw new BookingError("VALIDATION", ["Indica il motivo dell'annullamento: sarà visibile al docente."]);
  }

  const cancellable = rows.filter((r) => canCancelSlot(r.date, r.timeSlot.startTime, now));
  if (cancellable.length === 0) {
    throw new BookingError("NOT_CANCELLABLE", ["La prenotazione è già iniziata: non si può più annullare."]);
  }

  const ids = cancellable.map((r) => r.id);
  await prisma.$transaction(async (tx) => {
    await tx.booking.updateMany({
      where: { id: { in: ids }, status: { in: [...OCCUPYING] } },
      data: { status: "CANCELLED", cancelledAt: now, cancelledById: actor.id, cancellationReason: trimmedReason },
    });
    const sorted = [...cancellable].sort((a, b) => a.timeSlot.order - b.timeSlot.order);
    await writeAuditLog(
      {
        userId: actor.id,
        action: "BOOKING_CANCELLED",
        entityType: "Booking",
        entityId: key,
        details: {
          roomCode: rows[0].room.code,
          date: rows[0].date,
          slots: formatSlotRange(sorted[0].timeSlot, sorted[sorted.length - 1].timeSlot),
          ownerId,
          reason: trimmedReason,
        },
      },
      tx,
    );
  });

  return { cancelled: ids.length, skipped: rows.length - ids.length };
}

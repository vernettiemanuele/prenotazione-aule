// Amministrazione del calendario (SPEC §6.7 "Orario"): impostazioni dell'anno, fasce orarie,
// giorni di chiusura e limiti settimanali. Ciò che tocca prenotazioni esistenti passa da
// runConfigChange (anteprima + annullamento in blocco, SPEC §6.8).
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { addDays, parseDaysOfWeek } from "@/lib/booking/calendar";
import { BookingError } from "@/lib/booking/errors";
import { isIsoDate, todayInRome } from "@/lib/dates";
import type { RoomType } from "@/lib/generated/prisma/enums";
import type { Actor } from "./booking-service";
import { runConfigChange } from "./config-change";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
type Confirm = { confirm: boolean; reason?: string | null };

function requireAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new BookingError("FORBIDDEN", ["Operazione riservata all'amministratore."]);
}

function invalid(...messages: string[]): never {
  throw new BookingError("VALIDATION", messages);
}

// --- Impostazioni dell'anno -------------------------------------------------

export type SettingsInput = {
  schoolYearStart: string;
  lastLessonDay: string;
  schoolYearEnd: string;
  singleBookingWindowDays: number;
};

export async function updateSettings(actor: Actor, input: SettingsInput, opts: Confirm, now = new Date()) {
  requireAdmin(actor);
  const { schoolYearStart, lastLessonDay, schoolYearEnd, singleBookingWindowDays } = input;
  if (![schoolYearStart, lastLessonDay, schoolYearEnd].every(isIsoDate)) invalid("Date non valide.");
  if (!(schoolYearStart < lastLessonDay && lastLessonDay <= schoolYearEnd)) {
    invalid("Le date devono essere in ordine: inizio anno, ultimo giorno di lezione, fine anno scolastico.");
  }
  if (!Number.isInteger(singleBookingWindowDays) || singleBookingWindowDays < 1 || singleBookingWindowDays > 366) {
    invalid("La finestra di prenotazione va da 1 a 366 giorni.");
  }
  const current = await prisma.settings.findUniqueOrThrow({ where: { id: 1 } });
  // Solo l'anticipo della fine dell'anno tocca prenotazioni esistenti; le serie non vengono accorciate.
  const impactWhere = schoolYearEnd < current.schoolYearEnd ? { date: { gt: schoolYearEnd } } : null;
  return runConfigChange(
    actor,
    {
      ...opts,
      impactWhere,
      apply: (tx) => tx.settings.update({ where: { id: 1 }, data: input }),
      audit: () => ({
        action: "SETTINGS_UPDATED",
        entityType: "Settings",
        entityId: "1",
        details: {
          before: {
            schoolYearStart: current.schoolYearStart,
            lastLessonDay: current.lastLessonDay,
            schoolYearEnd: current.schoolYearEnd,
            singleBookingWindowDays: current.singleBookingWindowDays,
          },
          after: input,
        },
      }),
    },
    now,
  );
}

// --- Fasce orarie -----------------------------------------------------------

export type SlotInput = {
  label: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
};

function validateSlot(input: SlotInput) {
  const errors: string[] = [];
  if (!input.label.trim()) errors.push("Indica il nome della fascia (es. 1ª ora).");
  if (!TIME_RE.test(input.startTime) || !TIME_RE.test(input.endTime)) errors.push("Orari non validi (formato HH:mm).");
  else if (input.startTime >= input.endTime) errors.push("L'ora di fine deve seguire quella di inizio.");
  if (input.daysOfWeek.length === 0 || input.daysOfWeek.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) {
    errors.push("Scegli almeno un giorno.");
  }
  if (errors.length) invalid(...errors);
}

async function overlappingSlot(input: SlotInput, exceptId?: string) {
  const slots = await prisma.timeSlot.findMany({
    where: { validUntil: null, ...(exceptId ? { id: { not: exceptId } } : {}) },
  });
  return slots.find(
    (s) =>
      s.startTime < input.endTime &&
      input.startTime < s.endTime &&
      parseDaysOfWeek(s.daysOfWeek).some((d) => input.daysOfWeek.includes(d)),
  );
}

export async function createTimeSlot(actor: Actor, input: SlotInput & { validFrom: string | null }) {
  requireAdmin(actor);
  validateSlot(input);
  if (input.validFrom && !isIsoDate(input.validFrom)) invalid("Data di inizio non valida.");
  const clash = await overlappingSlot(input);
  if (clash) invalid(`Si sovrappone alla fascia ${clash.label} (${clash.startTime}–${clash.endTime}).`);
  const last = await prisma.timeSlot.aggregate({ _max: { order: true } });
  const slot = await prisma.$transaction(async (tx) => {
    const created = await tx.timeSlot.create({
      data: {
        label: input.label.trim(),
        startTime: input.startTime,
        endTime: input.endTime,
        daysOfWeek: input.daysOfWeek,
        validFrom: input.validFrom,
        order: (last._max.order ?? 0) + 1,
      },
    });
    await writeAuditLog(
      {
        userId: actor.id,
        action: "TIME_SLOT_UPDATED",
        entityType: "TimeSlot",
        entityId: created.id,
        details: { created: input },
      },
      tx,
    );
    return created;
  });
  return slot;
}

/** Il nome si cambia sempre; orari e giorni solo se la fascia non ha prenotazioni o lezioni future. */
export async function updateTimeSlot(actor: Actor, id: string, input: SlotInput, now = new Date()) {
  requireAdmin(actor);
  validateSlot(input);
  const slot = await prisma.timeSlot.findUnique({ where: { id } });
  if (!slot) throw new BookingError("NOT_FOUND", ["Fascia non trovata."]);
  const days = parseDaysOfWeek(slot.daysOfWeek);
  const timingChanged =
    slot.startTime !== input.startTime ||
    slot.endTime !== input.endTime ||
    days.length !== input.daysOfWeek.length ||
    days.some((d) => !input.daysOfWeek.includes(d));
  if (timingChanged) {
    const future = await prisma.booking.count({
      where: {
        timeSlotId: id,
        status: { in: ["ACTIVE", "PENDING"] },
        date: { gte: todayInRome(now) },
      },
    });
    if (future > 0) {
      invalid(
        `La fascia ha ${future} prenotazioni o lezioni future: non se ne possono cambiare orari e giorni.`,
        "Disattivala da una data e crea una fascia nuova.",
      );
    }
    const clash = await overlappingSlot(input, id);
    if (clash) invalid(`Si sovrappone alla fascia ${clash.label} (${clash.startTime}–${clash.endTime}).`);
  }
  await prisma.$transaction(async (tx) => {
    await tx.timeSlot.update({
      where: { id },
      data: { ...input, label: input.label.trim() },
    });
    await writeAuditLog(
      {
        userId: actor.id,
        action: "TIME_SLOT_UPDATED",
        entityType: "TimeSlot",
        entityId: id,
        details: {
          before: {
            label: slot.label,
            startTime: slot.startTime,
            endTime: slot.endTime,
            daysOfWeek: days,
          },
          after: input,
        },
      },
      tx,
    );
  });
}

/** Disattiva la fascia dal giorno indicato (incluso), annullando le occorrenze successive. */
export async function deactivateTimeSlot(actor: Actor, id: string, fromDate: string, opts: Confirm, now = new Date()) {
  requireAdmin(actor);
  if (!isIsoDate(fromDate)) invalid("Data non valida.");
  if (fromDate <= todayInRome(now)) invalid("La fascia si può disattivare solo da domani in poi.");
  const slot = await prisma.timeSlot.findUnique({ where: { id } });
  if (!slot) throw new BookingError("NOT_FOUND", ["Fascia non trovata."]);
  return runConfigChange(
    actor,
    {
      ...opts,
      impactWhere: { timeSlotId: id, date: { gte: fromDate } },
      apply: (tx) =>
        tx.timeSlot.update({
          where: { id },
          data: { validUntil: addDays(fromDate, -1) },
        }),
      audit: () => ({
        action: "TIME_SLOT_UPDATED",
        entityType: "TimeSlot",
        entityId: id,
        details: { label: slot.label, deactivatedFrom: fromDate },
      }),
    },
    now,
  );
}

export async function reactivateTimeSlot(actor: Actor, id: string) {
  requireAdmin(actor);
  await prisma.$transaction(async (tx) => {
    const slot = await tx.timeSlot.update({
      where: { id },
      data: { validUntil: null },
    });
    await writeAuditLog(
      {
        userId: actor.id,
        action: "TIME_SLOT_UPDATED",
        entityType: "TimeSlot",
        entityId: id,
        details: { label: slot.label, reactivated: true },
      },
      tx,
    );
  });
}

/** Eliminazione possibile solo per fasce mai usate. */
export async function deleteTimeSlot(actor: Actor, id: string) {
  requireAdmin(actor);
  const [bookings, series] = await Promise.all([
    prisma.booking.count({ where: { timeSlotId: id } }),
    prisma.bookingSeries.count({ where: { timeSlots: { some: { id } } } }),
  ]);
  if (bookings + series > 0) invalid("La fascia è già stata usata da prenotazioni o lezioni: si può solo disattivare.");
  await prisma.$transaction(async (tx) => {
    const slot = await tx.timeSlot.delete({ where: { id } });
    await writeAuditLog(
      {
        userId: actor.id,
        action: "TIME_SLOT_UPDATED",
        entityType: "TimeSlot",
        entityId: id,
        details: { deleted: slot.label },
      },
      tx,
    );
  });
}

// --- Chiusure ---------------------------------------------------------------

export type ClosureInput = {
  startDate: string;
  endDate: string;
  reason: string;
};

export async function createClosure(actor: Actor, input: ClosureInput, opts: Confirm, now = new Date()) {
  requireAdmin(actor);
  const reason = input.reason.trim().slice(0, 120);
  if (!isIsoDate(input.startDate) || !isIsoDate(input.endDate)) invalid("Date non valide.");
  if (input.endDate < input.startDate) invalid("La data di fine non può precedere quella di inizio.");
  if (!reason) invalid("Indica il motivo della chiusura (es. Vacanze di Natale).");
  return runConfigChange(
    actor,
    {
      ...opts,
      impactWhere: { date: { gte: input.startDate, lte: input.endDate } },
      apply: (tx) =>
        tx.closureDay.create({
          data: { startDate: input.startDate, endDate: input.endDate, reason },
        }),
      audit: (closure) => ({
        action: "CLOSURE_CREATED",
        entityType: "ClosureDay",
        entityId: closure.id,
        details: { ...input, reason },
      }),
    },
    now,
  );
}

/** Le lezioni annullate dalla chiusura non vengono ricreate: per ripristinarle si reimporta l'orario. */
export async function deleteClosure(actor: Actor, id: string) {
  requireAdmin(actor);
  await prisma.$transaction(async (tx) => {
    const closure = await tx.closureDay.delete({ where: { id } }).catch(() => null);
    if (!closure) throw new BookingError("NOT_FOUND", ["Chiusura non trovata."]);
    await writeAuditLog(
      {
        userId: actor.id,
        action: "CLOSURE_DELETED",
        entityType: "ClosureDay",
        entityId: id,
        details: {
          startDate: closure.startDate,
          endDate: closure.endDate,
          reason: closure.reason,
        },
      },
      tx,
    );
  });
}

// --- Limiti settimanali -----------------------------------------------------

export async function setWeeklyLimits(actor: Actor, limits: { roomType: RoomType; maxHoursPerWeek: number | null }[]) {
  requireAdmin(actor);
  for (const l of limits) {
    if (l.maxHoursPerWeek !== null && (!Number.isInteger(l.maxHoursPerWeek) || l.maxHoursPerWeek < 1 || l.maxHoursPerWeek > 60)) {
      invalid("Il limite va da 1 a 60 ore a settimana (vuoto = nessun limite).");
    }
  }
  await prisma.$transaction(async (tx) => {
    for (const l of limits) {
      await tx.weeklyLimit.upsert({
        where: { roomType: l.roomType },
        create: l,
        update: { maxHoursPerWeek: l.maxHoursPerWeek },
      });
    }
    await writeAuditLog(
      {
        userId: actor.id,
        action: "WEEKLY_LIMIT_UPDATED",
        entityType: "WeeklyLimit",
        entityId: "all",
        details: { limits },
      },
      tx,
    );
  });
}

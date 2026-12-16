// Orario curricolare (SPEC §6.6): ogni lezione è una BookingSeries LESSON di una sola fascia
// (aula + giorno + fascia), dalla data scelta all'ultimo giorno di lezione.
// Editor a griglia e import CSV usano la stessa operazione: "sostituisci queste celle
// (o tutto l'orario) a partire da una data", con anteprima e annullamento in blocco
// delle prenotazioni in conflitto (SPEC §6.8).
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { isStaffOrAdmin } from "@/lib/auth/permissions";
import { addDays, type SlotInfo } from "@/lib/booking/calendar";
import { BookingError, isUniqueConstraintError } from "@/lib/booking/errors";
import { cellKey, lessonDates, normalizeClassName, parseTimetableCsv, replacementEffect } from "@/lib/booking/timetable";
import { todayInRome } from "@/lib/dates";
import type { Role } from "@/lib/generated/prisma/enums";
import { loadSettings, loadTimeSlots } from "./calendar-data";

type Actor = { id: string; role: Role };
type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type Db = typeof prisma | Tx;

export type Cell = { roomId: string; weekday: number; slotId: string };
export type LessonInput = Cell & {
  /** Classi della lezione (più di una = lezione abbinata); vuoto per attività senza classe. */
  classNames: string[];
  /** Il primo è il docente principale, gli altri sono in compresenza. */
  teacherIds: string[];
  /** Materia, mostrata come descrizione della lezione. */
  subject: string | null;
};

export type TimetableChange = {
  fromDate: string;
  /** "all": tutto l'orario (import); "cells": solo le celle indicate (editor a griglia). */
  scope: { kind: "all" } | { kind: "cells"; cells: Cell[] };
  lessons: LessonInput[];
};

const OCCUPYING = ["ACTIVE", "PENDING"] as const;

/** Prima data utile per modificare l'orario: domani (le lezioni di oggi e passate non si toccano). */
export function earliestTimetableDate(now: Date = new Date()) {
  return addDays(todayInRome(now), 1);
}

async function computePlan(db: Db, actor: Actor, change: TimetableChange, now: Date) {
  if (!isStaffOrAdmin(actor.role)) throw new BookingError("FORBIDDEN", ["Solo staff e amministratori gestiscono l'orario."]);
  const settings = await loadSettings();
  const earliest = earliestTimetableDate(now);
  if (change.fromDate < earliest) {
    throw new BookingError("VALIDATION", ["L'orario si può modificare solo a partire da domani."]);
  }
  const fromDate = change.fromDate < settings.schoolYearStart ? settings.schoolYearStart : change.fromDate;
  if (fromDate > settings.lastLessonDay) {
    throw new BookingError("VALIDATION", ["La data è successiva all'ultimo giorno di lezione."]);
  }

  const scopeKeys =
    change.scope.kind === "cells" ? new Set(change.scope.cells.map((c) => cellKey(c.roomId, c.weekday, c.slotId))) : null;
  if (scopeKeys && change.lessons.some((l) => !scopeKeys.has(cellKey(l.roomId, l.weekday, l.slotId)))) {
    throw new BookingError("VALIDATION", ["Lezione fuori dalle celle selezionate."]);
  }

  const [slots, closures] = await Promise.all([
    loadTimeSlots(),
    db.closureDay.findMany({ where: { endDate: { gte: fromDate } } }),
  ]);
  const slotById = new Map(slots.map((s) => [s.id, s]));

  // Lezioni esistenti toccate dalla sostituzione.
  const scopeRooms = change.scope.kind === "cells" ? [...new Set(change.scope.cells.map((c) => c.roomId))] : null;
  const existing = await db.bookingSeries.findMany({
    where: {
      kind: "LESSON",
      status: { in: [...OCCUPYING] },
      endDate: { gte: fromDate },
      ...(scopeRooms ? { roomId: { in: scopeRooms } } : {}),
    },
    include: { timeSlots: { select: { id: true } } },
  });
  const affected = existing
    .filter((s) => !scopeKeys || s.timeSlots.some((t) => scopeKeys.has(cellKey(s.roomId, s.weekday, t.id))))
    .map((s) => ({ series: s, effect: replacementEffect(s, fromDate) }))
    .filter((a) => a.effect.action !== "keep");
  const affectedIds = new Set(affected.map((a) => a.series.id));

  // Nuove lezioni con le rispettive date.
  const newLessons = change.lessons.map((lesson) => {
    const slot = slotById.get(lesson.slotId);
    if (!slot) throw new BookingError("VALIDATION", ["Fascia non valida."]);
    const { startDate, dates } = lessonDates({
      weekday: lesson.weekday,
      slot: slot as SlotInfo,
      fromDate,
      endDate: settings.lastLessonDay,
      closures,
    });
    if (lesson.teacherIds.length === 0) throw new BookingError("VALIDATION", ["Ogni lezione deve avere un docente."]);
    const classNames = [...new Set(lesson.classNames.map(normalizeClassName).filter(Boolean))];
    return { ...lesson, classNames, slot, startDate, dates };
  });

  // Prenotazioni (o lezioni non coinvolte) che occupano gli slot delle nuove lezioni.
  const wanted = new Set(newLessons.flatMap((l) => l.dates.map((d) => `${l.roomId}|${d}|${l.slotId}`)));
  const lessonRooms = [...new Set(newLessons.map((l) => l.roomId))];
  const occupying = lessonRooms.length
    ? await db.booking.findMany({
        where: {
          roomId: { in: lessonRooms },
          date: { gte: fromDate, lte: settings.lastLessonDay },
          status: { in: [...OCCUPYING] },
        },
        include: {
          room: { select: { code: true, name: true } },
          timeSlot: { select: { label: true, order: true } },
          owner: { select: { displayName: true } },
          schoolClass: { select: { name: true } },
        },
        orderBy: [{ date: "asc" }],
      })
    : [];
  const conflicts = occupying.filter(
    (b) => wanted.has(`${b.roomId}|${b.date}|${b.timeSlotId}`) && !(b.seriesId && affectedIds.has(b.seriesId)),
  );

  const existingClasses = await db.schoolClass.findMany({ select: { id: true, name: true } });
  const classByName = new Map(existingClasses.map((c) => [normalizeClassName(c.name), c]));
  const newClasses = [...new Set(newLessons.flatMap((l) => l.classNames).filter((n) => !classByName.has(n)))].sort();

  return { fromDate, affected, newLessons, conflicts, classByName, newClasses };
}

export type TimetablePreview = {
  fromDate: string;
  created: number;
  occurrences: number;
  replaced: number;
  newClasses: string[];
  conflicts: {
    id: string;
    date: string;
    roomCode: string;
    slotLabel: string;
    description: string;
  }[];
};

export async function previewTimetableChange(
  actor: Actor,
  change: TimetableChange,
  now: Date = new Date(),
): Promise<TimetablePreview> {
  const plan = await computePlan(prisma, actor, change, now);
  return {
    fromDate: plan.fromDate,
    created: plan.newLessons.filter((l) => l.dates.length > 0).length,
    occurrences: plan.newLessons.reduce((n, l) => n + l.dates.length, 0),
    replaced: plan.affected.length,
    newClasses: plan.newClasses,
    conflicts: plan.conflicts.map((b) => ({
      id: b.id,
      date: b.date,
      roomCode: b.room.code,
      slotLabel: b.timeSlot.label,
      description:
        b.kind === "LESSON"
          ? `lezione${(b.schoolClass?.name ?? b.classNote) ? ` ${b.schoolClass?.name ?? b.classNote}` : ""} (${b.owner.displayName})`
          : `${b.status === "PENDING" ? "richiesta in attesa" : "prenotazione"} di ${b.owner.displayName}${b.purpose ? ` — ${b.purpose}` : ""}`,
    })),
  };
}

/**
 * Applica la modifica in un'unica transazione. Le prenotazioni in conflitto vengono annullate
 * con il motivo indicato (obbligatorio se ce ne sono), visibile ai docenti nello storico.
 */
export async function applyTimetableChange(
  actor: Actor,
  change: TimetableChange,
  options: { reason?: string | null; source: "grid" | "import" },
  now: Date = new Date(),
) {
  const reason = options.reason?.trim() || null;
  try {
    return await prisma.$transaction(
      async (tx) => {
        const plan = await computePlan(tx, actor, change, now);
        if (plan.conflicts.length > 0 && !reason) {
          throw new BookingError("VALIDATION", [
            "Ci sono prenotazioni in conflitto: indica il motivo dell'annullamento, sarà visibile ai docenti.",
          ]);
        }

        // 1. Prenotazioni in conflitto.
        if (plan.conflicts.length > 0) {
          await tx.booking.updateMany({
            where: { id: { in: plan.conflicts.map((b) => b.id) }, status: { in: [...OCCUPYING] } },
            data: { status: "CANCELLED", cancelledAt: now, cancelledById: actor.id, cancellationReason: reason },
          });
          await writeAuditLog(
            {
              userId: actor.id,
              action: "BOOKING_CANCELLED",
              entityType: "Booking",
              entityId: "orario",
              details: { reason, bookings: plan.conflicts.map((b) => ({ id: b.id, room: b.room.code, date: b.date, owner: b.ownerId })) },
            },
            tx,
          );
        }

        // 2. Lezioni sostituite: chiuse al giorno prima o annullate.
        for (const { series, effect } of plan.affected) {
          await tx.booking.updateMany({
            where: { seriesId: series.id, date: { gte: plan.fromDate }, status: { in: [...OCCUPYING] } },
            data: { status: "CANCELLED", cancelledAt: now, cancelledById: actor.id, cancellationReason: "Orario modificato" },
          });
          await tx.bookingSeries.update({
            where: { id: series.id },
            data: effect.action === "end" ? { endDate: effect.newEndDate } : { status: "CANCELLED" },
          });
        }

        // 3. Classi nuove.
        for (const name of plan.newClasses) {
          const created = await tx.schoolClass.create({ data: { name, ...classDetails(name) } });
          plan.classByName.set(name, created);
        }

        // 4. Nuove lezioni.
        const { lastLessonDay } = await loadSettings();
        let occurrences = 0;
        for (const lesson of plan.newLessons) {
          if (lesson.dates.length === 0) continue;
          // Una sola classe → classId; lezione abbinata → nomi in classNote ("1A INF + 1A ROB").
          const classes = lesson.classNames.map((n) => plan.classByName.get(n)!);
          const classId = classes.length === 1 ? classes[0].id : null;
          const classNote = classes.length > 1 ? classes.map((c) => c.name).join(" + ") : null;
          const [ownerId, ...coTeacherIds] = lesson.teacherIds;
          const series = await tx.bookingSeries.create({
            data: {
              kind: "LESSON",
              roomId: lesson.roomId,
              ownerId,
              createdById: actor.id,
              weekday: lesson.weekday,
              startDate: lesson.startDate,
              endDate: lastLessonDay,
              classId,
              classNote,
              purpose: lesson.subject,
              status: "ACTIVE",
              timeSlots: { connect: [{ id: lesson.slotId }] },
              coTeachers: { connect: coTeacherIds.map((id) => ({ id })) },
            },
          });
          await tx.booking.createMany({
            data: lesson.dates.map((date) => ({
              kind: "LESSON" as const,
              roomId: lesson.roomId,
              timeSlotId: lesson.slotId,
              date,
              ownerId,
              createdById: actor.id,
              seriesId: series.id,
              classId,
              classNote,
              purpose: lesson.subject,
              status: "ACTIVE" as const,
            })),
          });
          occurrences += lesson.dates.length;
        }

        const summary = {
          fromDate: plan.fromDate,
          created: plan.newLessons.filter((l) => l.dates.length > 0).length,
          replaced: plan.affected.length,
          cancelledBookings: plan.conflicts.length,
          newClasses: plan.newClasses,
          occurrences,
        };
        await writeAuditLog(
          {
            userId: actor.id,
            action: options.source === "import" ? "LESSONS_IMPORTED" : "LESSONS_UPDATED",
            entityType: "Timetable",
            entityId: plan.fromDate,
            details: { ...summary, reason },
          },
          tx,
        );
        return summary;
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new BookingError("CONFLICT", ["Qualcuno ha appena prenotato uno degli slot. Rivedi l'anteprima e riprova."]);
    }
    throw error;
  }
}

/** Legge un CSV dell'orario confrontandolo con aule, fasce, utenti e classi del database. */
export async function parseTimetableImport(text: string) {
  const [rooms, slots, users, classes] = await Promise.all([
    prisma.room.findMany({ where: { active: true }, select: { id: true, code: true } }),
    loadTimeSlots(),
    prisma.user.findMany({ where: { active: true }, select: { id: true, username: true, email: true } }),
    prisma.schoolClass.findMany({ select: { id: true, name: true } }),
  ]);
  const userMap = new Map<string, { id: string }>();
  for (const u of users) {
    userMap.set(u.username.toLowerCase(), u);
    if (u.email) userMap.set(u.email.toLowerCase(), u);
  }
  return parseTimetableCsv(text, {
    rooms: new Map(rooms.map((r) => [r.code.toUpperCase(), r])),
    slots,
    users: userMap,
    classes: new Map(classes.map((c) => [normalizeClassName(c.name), c])),
  });
}

/** "3A INF" → anno 3 e indirizzo "INF", per le classi create dall'orario. */
function classDetails(name: string) {
  const match = name.match(/^([1-5])[A-Z]\s+(.+)$/);
  return match ? { year: Number(match[1]), track: match[2] } : {};
}

// Orario curricolare (SPEC §6.6). Funzioni pure: lettura del CSV, date delle lezioni,
// effetto di una sostituzione dell'orario sulle lezioni esistenti.
import { addDays, isoWeekday, isSlotActiveOn, type ClosureInfo, type SlotInfo } from "./calendar";
import { planSeries } from "./series";

// --- CSV: aula;giorno;fascia;classe;docente --------------------------------------

const WEEKDAYS: Record<string, number> = {
  lun: 1, lunedi: 1, "lunedì": 1,
  mar: 2, martedi: 2, "martedì": 2,
  mer: 3, mercoledi: 3, "mercoledì": 3,
  gio: 4, giovedi: 4, "giovedì": 4,
  ven: 5, venerdi: 5, "venerdì": 5,
  sab: 6, sabato: 6,
};

export function parseWeekday(value: string): number | null {
  const v = value.trim().toLowerCase();
  if (/^[1-6]$/.test(v)) return Number(v);
  return WEEKDAYS[v] ?? null;
}

/** "3", "3ª ora", "3a", "3° ora" → 3 */
export function parseSlotOrder(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2})/);
  return match ? Number(match[1]) : null;
}

/** Nome classe normalizzato: spazi singoli, maiuscole ("4a  inf" → "4A INF"). */
export function normalizeClassName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export type TimetableLookups = {
  /** Aule attive per codice (maiuscolo). */
  rooms: Map<string, { id: string }>;
  slots: SlotInfo[];
  /** Utenti attivi per username ed email (minuscoli). */
  users: Map<string, { id: string }>;
  /** Classi esistenti per nome normalizzato. */
  classes: Map<string, { id: string; name: string }>;
};

export type ParsedLesson = {
  line: number;
  roomId: string;
  weekday: number;
  slotId: string;
  /** Nome normalizzato; classId è null se la classe va creata. */
  className: string;
  classId: string | null;
  teacherId: string;
};

export type CsvError = { line: number; message: string };

export function parseTimetableCsv(text: string, lookups: TimetableLookups) {
  const lessons: ParsedLesson[] = [];
  const errors: CsvError[] = [];
  const newClasses = new Set<string>();
  const seen = new Map<string, number>();

  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trim();
    if (!text || text.startsWith("#")) return;
    const separator = text.includes(";") ? ";" : text.includes("\t") ? "\t" : ",";
    const fields = text.split(separator).map((f) => f.trim().replace(/^"(.*)"$/, "$1").trim());
    if (index === 0 && fields[0].toLowerCase() === "aula") return; // intestazione

    if (fields.length !== 5) {
      errors.push({ line, message: `servono 5 campi (aula;giorno;fascia;classe;docente), trovati ${fields.length}` });
      return;
    }
    const [roomCode, dayText, slotText, classText, teacherText] = fields;
    const problems: string[] = [];

    const room = lookups.rooms.get(roomCode.toUpperCase());
    if (!room) problems.push(`aula "${roomCode}" non trovata`);
    const weekday = parseWeekday(dayText);
    if (!weekday) problems.push(`giorno "${dayText}" non valido (lun…ven)`);
    const order = parseSlotOrder(slotText);
    const slot = order ? lookups.slots.find((s) => s.order === order) : undefined;
    if (!slot) problems.push(`fascia "${slotText}" non trovata`);
    else if (weekday && !slot.daysOfWeek.includes(weekday)) problems.push(`la ${slot.label} non è prevista in quel giorno`);
    const className = normalizeClassName(classText);
    if (!className) problems.push("classe mancante");
    const teacher = lookups.users.get(teacherText.toLowerCase());
    if (!teacher) problems.push(`docente "${teacherText}" non trovato`);

    if (problems.length > 0 || !room || !weekday || !slot || !teacher) {
      errors.push({ line, message: problems.join("; ") });
      return;
    }

    const key = `${room.id}|${weekday}|${slot.id}`;
    const previous = seen.get(key);
    if (previous) {
      errors.push({ line, message: `aula, giorno e fascia già presenti alla riga ${previous}` });
      return;
    }
    seen.set(key, line);

    const existing = lookups.classes.get(className);
    if (!existing) newClasses.add(className);
    lessons.push({
      line,
      roomId: room.id,
      weekday,
      slotId: slot.id,
      className: existing?.name ?? className,
      classId: existing?.id ?? null,
      teacherId: teacher.id,
    });
  });

  return { lessons, errors, newClasses: [...newClasses].sort() };
}

// --- Date delle lezioni -------------------------------------------------------------

/** Primo giorno ≥ date che cade nel giorno della settimana indicato. */
export function firstWeekdayOnOrAfter(date: string, weekday: number): string {
  return addDays(date, (weekday - isoWeekday(date) + 7) % 7);
}

/** Date di una lezione settimanale tra fromDate e endDate, saltando chiusure e date in cui la fascia non vale. */
export function lessonDates(params: {
  weekday: number;
  slot: SlotInfo;
  fromDate: string;
  endDate: string;
  closures: ClosureInfo[];
}): { startDate: string; dates: string[] } {
  const startDate = firstWeekdayOnOrAfter(params.fromDate, params.weekday);
  if (startDate > params.endDate) return { startDate, dates: [] };
  const plan = planSeries({ startDate, endDate: params.endDate, slots: [params.slot], closures: params.closures });
  return { startDate, dates: plan.dates.filter((d) => isSlotActiveOn(params.slot, d)) };
}

// --- Sostituzione dell'orario da una data -------------------------------------------

export type ExistingLesson = { id: string; startDate: string; endDate: string };

/**
 * Cosa succede a una lezione esistente quando l'orario viene sostituito da fromDate:
 * finisce prima (endDate = giorno precedente), viene annullata del tutto se non era ancora iniziata,
 * oppure resta com'è se termina prima di fromDate.
 */
export function replacementEffect(lesson: ExistingLesson, fromDate: string):
  | { action: "keep" }
  | { action: "end"; newEndDate: string }
  | { action: "cancel" } {
  if (lesson.endDate < fromDate) return { action: "keep" };
  if (lesson.startDate >= fromDate) return { action: "cancel" };
  return { action: "end", newEndDate: addDays(fromDate, -1) };
}

export function cellKey(roomId: string, weekday: number, slotId: string) {
  return `${roomId}|${weekday}|${slotId}`;
}

export const WEEKDAY_SHORT = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

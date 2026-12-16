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
  /** Righe del file che descrivono questa cella (più righe = lezione abbinata o in compresenza). */
  lines: number[];
  roomId: string;
  weekday: number;
  slotId: string;
  /** Nomi delle classi (canonici se la classe esiste già); vuoto per attività senza classe. */
  classNames: string[];
  /** Il primo è il docente principale, gli altri sono in compresenza. */
  teacherIds: string[];
  subject: string | null;
};

export type CsvError = { line: number; message: string };

/**
 * Legge il CSV `aula;giorno;fascia;classe;docente[;materia]`.
 * - più classi nella stessa cella separate da "+" (lezioni abbinate), classe vuota ammessa;
 * - più docenti separati da "," (compresenza): il primo è il principale;
 * - righe diverse per la stessa aula, giorno e fascia vengono unite.
 */
export function parseTimetableCsv(text: string, lookups: TimetableLookups) {
  const errors: CsvError[] = [];
  const newClasses = new Set<string>();
  const byCell = new Map<string, ParsedLesson>();

  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let headerSeen = false;
  lines.forEach((raw, index) => {
    const line = index + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const separator = trimmed.includes(";") ? ";" : trimmed.includes("\t") ? "\t" : ",";
    const fields = trimmed.split(separator).map((f) => f.trim().replace(/^"(.*)"$/, "$1").trim());
    if (!headerSeen && fields[0].toLowerCase() === "aula") {
      headerSeen = true;
      return;
    }
    headerSeen = true;

    if (fields.length < 5 || fields.length > 6) {
      errors.push({ line, message: `servono 5 o 6 campi (aula;giorno;fascia;classe;docente;materia), trovati ${fields.length}` });
      return;
    }
    const [roomCode, dayText, slotText, classText, teacherText, subjectText = ""] = fields;
    const problems: string[] = [];

    const room = lookups.rooms.get(roomCode.toUpperCase());
    if (!room) problems.push(`aula "${roomCode}" non trovata`);
    const weekday = parseWeekday(dayText);
    if (!weekday) problems.push(`giorno "${dayText}" non valido (lun…ven)`);
    const order = parseSlotOrder(slotText);
    const slot = order ? lookups.slots.find((s) => s.order === order) : undefined;
    if (!slot) problems.push(`fascia "${slotText}" non trovata`);
    else if (weekday && !slot.daysOfWeek.includes(weekday)) problems.push(`la ${slot.label} non è prevista in quel giorno`);

    const teacherKeys = teacherText.split(",").map((t) => t.trim()).filter(Boolean);
    if (teacherKeys.length === 0) problems.push("docente mancante");
    const teacherIds: string[] = [];
    for (const key of teacherKeys) {
      const teacher = lookups.users.get(key.toLowerCase());
      if (teacher) teacherIds.push(teacher.id);
      else problems.push(`docente "${key}" non trovato`);
    }

    if (problems.length > 0 || !room || !weekday || !slot) {
      errors.push({ line, message: problems.join("; ") });
      return;
    }

    const classNames = classText
      .split("+")
      .map(normalizeClassName)
      .filter(Boolean)
      .map((name) => {
        const existing = lookups.classes.get(name);
        if (!existing) newClasses.add(name);
        return existing?.name ?? name;
      });
    const subject = subjectText.trim() || null;

    const key = `${room.id}|${weekday}|${slot.id}`;
    const current = byCell.get(key);
    if (!current) {
      byCell.set(key, { lines: [line], roomId: room.id, weekday, slotId: slot.id, classNames, teacherIds, subject });
      return;
    }
    current.lines.push(line);
    for (const name of classNames) if (!current.classNames.includes(name)) current.classNames.push(name);
    for (const id of teacherIds) if (!current.teacherIds.includes(id)) current.teacherIds.push(id);
    if (subject && subject !== current.subject) current.subject = current.subject ? `${current.subject} / ${subject}` : subject;
  });

  const lessons = [...byCell.values()];
  return {
    lessons,
    errors,
    newClasses: [...newClasses].sort(),
    /** Celle descritte da più righe (lezioni abbinate o in compresenza). */
    merged: lessons.filter((l) => l.lines.length > 1).length,
  };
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

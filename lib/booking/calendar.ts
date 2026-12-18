// Calendario scolastico: giorni, fasce orarie e chiusure. Funzioni pure.
// Le date sono stringhe "YYYY-MM-DD" (giorno civile a Roma); gli istanti si ottengono
// sempre con date-fns-tz, mai sommando ore a mano (SPEC §3, cambio ora legale/solare).
import { fromZonedTime } from "date-fns-tz";
import { SCHOOL_TIME_ZONE, todayInRome } from "@/lib/dates";

export type SlotInfo = {
  id: string;
  order: number;
  label: string; // "3ª ora"
  startTime: string; // "HH:mm"
  endTime: string;
  daysOfWeek: number[]; // ISO: 1 = lunedì … 7 = domenica
  validFrom?: string | null;
  validUntil?: string | null;
};

export type ClosureInfo = { startDate: string; endDate: string; reason: string };

function utcMidnight(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

/** Giorno della settimana ISO (1 = lunedì … 7 = domenica) di una data di calendario. */
export function isoWeekday(date: string): number {
  const day = utcMidnight(date).getUTCDay();
  return day === 0 ? 7 : day;
}

/** Somma giorni di calendario (nessun effetto del fuso: si lavora in UTC a mezzanotte). */
export function addDays(date: string, days: number): string {
  const d = utcMidnight(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Differenza in giorni di calendario: b − a. */
export function daysBetween(a: string, b: string): number {
  return Math.round((utcMidnight(b).getTime() - utcMidnight(a).getTime()) / 86_400_000);
}

/** Istante di inizio della fascia in quella data, nell'ora di Roma (corretto anche nei giorni del cambio d'ora). */
export function slotStartInstant(date: string, startTime: string): Date {
  return fromZonedTime(`${date}T${startTime}:00`, SCHOOL_TIME_ZONE);
}

export function slotEndInstant(date: string, endTime: string): Date {
  return fromZonedTime(`${date}T${endTime}:00`, SCHOOL_TIME_ZONE);
}

/** La fascia esiste in quella data? (giorno della settimana e periodo di validità) */
export function isSlotActiveOn(slot: Pick<SlotInfo, "daysOfWeek" | "validFrom" | "validUntil">, date: string): boolean {
  if (!slot.daysOfWeek.includes(isoWeekday(date))) return false;
  if (slot.validFrom && date < slot.validFrom) return false;
  if (slot.validUntil && date > slot.validUntil) return false;
  return true;
}

/** Fasce della giornata, in ordine. */
export function slotsForDate<T extends SlotInfo>(slots: T[], date: string): T[] {
  return slots.filter((s) => isSlotActiveOn(s, date)).sort((a, b) => a.order - b.order);
}

/** Chiusura che comprende la data, se c'è. */
export function closureOn<T extends ClosureInfo>(closures: T[], date: string): T | null {
  return closures.find((c) => c.startDate <= date && date <= c.endDate) ?? null;
}

/**
 * Fascia da proporre: per oggi quella in corso o la prossima (l'ultima se la giornata è finita);
 * per un altro giorno la prima.
 */
export function currentOrNextSlot<T extends SlotInfo>(daySlots: T[], date: string, now: Date = new Date()): T | null {
  if (daySlots.length === 0) return null;
  if (date !== todayInRome(now)) return daySlots[0];
  return daySlots.find((s) => slotEndInstant(date, s.endTime) > now) ?? daySlots[daySlots.length - 1];
}

/** Le fasce scelte sono consecutive (adiacenti per ordine tra quelle della giornata)? */
export function areConsecutive(selected: Pick<SlotInfo, "id">[], daySlots: Pick<SlotInfo, "id">[]): boolean {
  const positions = selected.map((s) => daySlots.findIndex((d) => d.id === s.id)).sort((a, b) => a - b);
  if (positions.some((p) => p < 0)) return false;
  return positions.every((p, i) => i === 0 || p === positions[i - 1] + 1);
}

/** Valore JSON di TimeSlot.daysOfWeek → array di giorni ISO validi. */
export function parseDaysOfWeek(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7);
}

const WEEKDAYS = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
const MONTHS = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

/** "2026-12-15" → "martedì 15 dicembre 2026". */
export function formatLongDateIt(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${WEEKDAYS[isoWeekday(date) - 1]} ${d} ${MONTHS[m - 1]} ${y}`;
}

/** "2026-12-15" → { weekday: "mar", day: "15", month: "dic" } per i riquadri data. */
export function dateParts(date: string) {
  const [, m, d] = date.split("-").map(Number);
  return { weekday: WEEKDAYS[isoWeekday(date) - 1].slice(0, 3), day: String(d), month: MONTHS[m - 1].slice(0, 3) };
}

/** Giorno con lezioni più vicino nella direzione indicata (salta weekend e giorni senza fasce). */
export function adjacentSchoolDay(slots: SlotInfo[], date: string, direction: 1 | -1): string {
  let candidate = addDays(date, direction);
  for (let i = 0; i < 14 && slotsForDate(slots, candidate).length === 0; i++) {
    candidate = addDays(candidate, direction);
  }
  return candidate;
}

/** Iniziale maiuscola (per date e ricorrenze a inizio frase). */
export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** I giorni da lunedì a venerdì della settimana che contiene la data. */
export function schoolWeekOf(date: string): string[] {
  const monday = addDays(date, 1 - isoWeekday(date));
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

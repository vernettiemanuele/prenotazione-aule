// Date di calendario della scuola: stringhe "YYYY-MM-DD" interpretate nel fuso Europe/Rome.
// Nessun calcolo manuale sulle ore: si passa sempre da date-fns-tz.
import { formatInTimeZone } from "date-fns-tz";

export const SCHOOL_TIME_ZONE = "Europe/Rome";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

/** Data di oggi a Roma, come "YYYY-MM-DD". */
export function todayInRome(now: Date = new Date()): string {
  return formatInTimeZone(now, SCHOOL_TIME_ZONE, "yyyy-MM-dd");
}

/** "2027-06-09" → "09/06/2027". */
export function formatDateIt(isoDate: string): string {
  if (!isIsoDate(isoDate)) throw new Error(`Data non valida: ${isoDate}`);
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

/** Istante → "gg/mm/aaaa HH:mm" nell'ora di Roma. */
export function formatDateTimeIt(instant: Date): string {
  return formatInTimeZone(instant, SCHOOL_TIME_ZONE, "dd/MM/yyyy HH:mm");
}

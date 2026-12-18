// Limite settimanale per docente e scadenza delle richieste (SPEC §6.2, §6.5). Funzioni pure.
import { addDays, isoWeekday, slotStartInstant } from "./calendar";

/** Lunedì della settimana che contiene la data (settimana da lunedì a domenica). */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date));
}

/** Ore prenotate per settimana: ogni data vale `hoursPerDate` ore (le fasce scelte). */
export function hoursByWeek(dates: string[], hoursPerDate = 1): Map<string, number> {
  const result = new Map<string, number>();
  for (const date of dates) {
    const week = weekStart(date);
    result.set(week, (result.get(week) ?? 0) + hoursPerDate);
  }
  return result;
}

/**
 * Settimane in cui le ore già prenotate (attive e in attesa) più quelle nuove superano il limite.
 * `limit` null o undefined = nessun limite.
 */
export function weeksOverLimit(
  limit: number | null | undefined,
  existing: Map<string, number>,
  added: Map<string, number>,
): string[] {
  if (limit === null || limit === undefined) return [];
  return [...added.entries()]
    .filter(([week, hours]) => (existing.get(week) ?? 0) + hours > limit)
    .map(([week]) => week)
    .sort();
}

/** Una richiesta in attesa decade all'inizio della sua fascia (SPEC §6.5). */
export function isRequestExpired(date: string, startTime: string, now: Date): boolean {
  return slotStartInstant(date, startTime) <= now;
}

export const EXPIRED_REASON = "Scaduta: non approvata prima dell'inizio dell'ora";
export const WEEKLY_LIMIT_MESSAGE = "Superato il limite settimanale: la richiesta va approvata.";

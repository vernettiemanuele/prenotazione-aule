// Prenotazioni ricorrenti (SPEC §6.2 "Ripeti ogni settimana", §6.4). Funzioni pure.
import { formatDateIt } from "@/lib/dates";
import { canCancelSlot, validateSingleBooking, type RuleViolation, type SingleBookingContext } from "./rules";
import { addDays, closureOn, isSlotActiveOn, type ClosureInfo, type SlotInfo } from "./calendar";

/** Date settimanali da startDate a endDate inclusi (stesso giorno della settimana di startDate). */
export function weeklyDates(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  for (let d = startDate; d <= endDate; d = addDays(d, 7)) dates.push(d);
  return dates;
}

export type SkippedDate = { date: string; reason: string };

export type SeriesPlan = {
  /** Date in cui la serie andrebbe creata (tutte le fasce scelte esistono e la scuola è aperta). */
  dates: string[];
  /** Date saltate: chiusure o fasce non previste in quel giorno. Non sono conflitti. */
  skipped: SkippedDate[];
};

/** Occorrenze della serie tra le due date, saltando chiusure e giorni in cui le fasce non esistono. */
export function planSeries(params: {
  startDate: string;
  endDate: string;
  slots: SlotInfo[];
  closures: ClosureInfo[];
}): SeriesPlan {
  const plan: SeriesPlan = { dates: [], skipped: [] };
  for (const date of weeklyDates(params.startDate, params.endDate)) {
    const closure = closureOn(params.closures, date);
    if (closure) plan.skipped.push({ date, reason: closure.reason });
    else if (!params.slots.every((s) => isSlotActiveOn(s, date))) {
      plan.skipped.push({ date, reason: "Ora non prevista in questa data" });
    } else plan.dates.push(date);
  }
  return plan;
}

export type ConflictItem<O> = { slotId: string; occupant: O };
export type DateConflict<O> = { date: string; items: ConflictItem<O>[] };

/**
 * Separa le date libere da quelle in conflitto. Basta una fascia occupata (prenotazione,
 * richiesta in attesa o lezione) perché l'intera data sia in conflitto.
 * `occupied` ha chiavi "data|idFascia".
 */
export function classifyDates<O>(dates: string[], slotIds: string[], occupied: Map<string, O>) {
  const free: string[] = [];
  const conflicts: DateConflict<O>[] = [];
  for (const date of dates) {
    const items = slotIds.flatMap((slotId) => {
      const occupant = occupied.get(occupancyKey(date, slotId));
      return occupant ? [{ slotId, occupant }] : [];
    });
    if (items.length > 0) conflicts.push({ date, items });
    else free.push(date);
  }
  return { free, conflicts };
}

export function occupancyKey(date: string, slotId: string) {
  return `${date}|${slotId}`;
}

/**
 * Regole di una nuova serie: come la prenotazione singola sulla prima data (niente passato,
 * niente ore già iniziate, aula prenotabile, ore consecutive), senza la finestra dei 60 giorni,
 * più i limiti sulla data di fine. Le chiusure non bloccano: quelle date vengono saltate.
 */
export function validateSeries(ctx: Omit<SingleBookingContext, "closure"> & { endDate: string }): RuleViolation[] {
  const violations = validateSingleBooking({ ...ctx, closure: null }).filter(
    (v) => v.code !== "TOO_FAR" && v.code !== "OUTSIDE_SCHOOL_YEAR",
  );
  const { schoolYearStart, schoolYearEnd } = ctx.settings;
  if (ctx.date < schoolYearStart) {
    violations.push({ code: "OUTSIDE_SCHOOL_YEAR", message: `L'anno scolastico inizia il ${formatDateIt(schoolYearStart)}.` });
  }
  if (ctx.endDate < ctx.date) {
    violations.push({ code: "END_BEFORE_START", message: "La data di fine è precedente alla prima data." });
  }
  if (ctx.endDate > schoolYearEnd) {
    violations.push({
      code: "OUTSIDE_SCHOOL_YEAR",
      message: `Le ripetizioni non possono andare oltre la fine dell'anno scolastico (${formatDateIt(schoolYearEnd)}).`,
    });
  }
  return violations;
}

export type CancelMode = "one" | "following" | "all";

type SeriesRow = { id: string; date: string; status: string; timeSlot: { startTime: string } };

/**
 * Righe da annullare in una serie (SPEC §6.4):
 * - "one": solo le ore della data indicata;
 * - "following": quella data e le successive (la serie si chiude al giorno prima);
 * - "all": tutte le occorrenze future (le passate restano nello storico).
 * Restano escluse le ore già iniziate e quelle non più attive o in attesa.
 */
export function seriesCancellation(params: {
  rows: SeriesRow[];
  mode: CancelMode;
  pivotDate: string;
  seriesStartDate: string;
  seriesEndDate: string;
  now: Date;
}): { ids: string[]; newEndDate: string | null; seriesCancelled: boolean } {
  const { rows, mode, pivotDate, now } = params;
  const selected = rows.filter((r) => {
    if (r.status !== "ACTIVE" && r.status !== "PENDING") return false;
    if (mode === "one" && r.date !== pivotDate) return false;
    if (mode === "following" && r.date < pivotDate) return false;
    return canCancelSlot(r.date, r.timeSlot.startTime, now);
  });

  if (mode === "one") return { ids: selected.map((r) => r.id), newEndDate: null, seriesCancelled: false };
  if (mode === "following") {
    const newEndDate = addDays(pivotDate, -1);
    return {
      ids: selected.map((r) => r.id),
      newEndDate: newEndDate < params.seriesEndDate ? newEndDate : null,
      seriesCancelled: newEndDate < params.seriesStartDate,
    };
  }
  return { ids: selected.map((r) => r.id), newEndDate: null, seriesCancelled: true };
}

const WEEKDAY_NAMES = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];

/** "ogni martedì" */
export function weeklyLabel(weekday: number): string {
  return `ogni ${WEEKDAY_NAMES[weekday - 1]}`;
}

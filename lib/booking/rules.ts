// Regole di una nuova prenotazione singola (SPEC §6.2). Funzioni pure.
import type { BookingPolicy, BookingStatus, Role } from "@/lib/generated/prisma/enums";
import { canBookRoomWithPolicy, isStaffOrAdmin } from "@/lib/auth/permissions";
import { formatDateIt, todayInRome } from "@/lib/dates";
import { addDays, areConsecutive, slotStartInstant, type ClosureInfo, type SlotInfo } from "./calendar";

export type RuleViolationCode =
  | "NO_SLOTS"
  | "SLOT_NOT_ON_DAY"
  | "NOT_CONSECUTIVE"
  | "ROOM_NOT_BOOKABLE"
  | "ROOM_RESERVED"
  | "CLOSED"
  | "PAST"
  | "SLOT_STARTED"
  | "TOO_FAR"
  | "OUTSIDE_SCHOOL_YEAR"
  | "END_BEFORE_START";

export type RuleViolation = { code: RuleViolationCode; message: string };

export type RoomRules = {
  bookable: boolean;
  active: boolean;
  bookingPolicy: BookingPolicy;
  requiresApproval: boolean;
};

export type BookingSettings = {
  schoolYearStart: string;
  schoolYearEnd: string;
  singleBookingWindowDays: number;
};

export type SingleBookingContext = {
  now: Date;
  date: string;
  /** Fasce scelte dall'utente. */
  selectedSlots: SlotInfo[];
  /** Tutte le fasce previste in quella data, in ordine. */
  daySlots: SlotInfo[];
  room: RoomRules;
  actorRole: Role;
  settings: BookingSettings;
  closure: ClosureInfo | null;
};

/** Elenco delle regole violate; vuoto se la prenotazione è ammessa (i conflitti si verificano a parte, sul DB). */
export function validateSingleBooking(ctx: SingleBookingContext): RuleViolation[] {
  const violations: RuleViolation[] = [];
  const add = (code: RuleViolationCode, message: string) => violations.push({ code, message });

  if (!ctx.room.active || !ctx.room.bookable) add("ROOM_NOT_BOOKABLE", "Quest'aula non è prenotabile.");
  else if (!canBookRoomWithPolicy(ctx.actorRole, ctx.room.bookingPolicy)) {
    add("ROOM_RESERVED", "Quest'aula è riservata allo staff (preside, vicepresidi, segreteria).");
  }

  const today = todayInRome(ctx.now);
  const { schoolYearStart, schoolYearEnd, singleBookingWindowDays } = ctx.settings;

  if (ctx.date < today) add("PAST", "Non si può prenotare nel passato.");
  else if (ctx.date > addDays(today, singleBookingWindowDays)) {
    add("TOO_FAR", `Le prenotazioni singole si possono fare al massimo ${singleBookingWindowDays} giorni prima.`);
  }
  if (ctx.date < schoolYearStart || ctx.date > schoolYearEnd) {
    add(
      "OUTSIDE_SCHOOL_YEAR",
      `La data è fuori dall'anno scolastico (${formatDateIt(schoolYearStart)} – ${formatDateIt(schoolYearEnd)}).`,
    );
  }
  if (ctx.closure) add("CLOSED", `La scuola è chiusa in questa data: ${ctx.closure.reason}.`);

  if (ctx.selectedSlots.length === 0) {
    add("NO_SLOTS", "Seleziona almeno un'ora.");
    return violations;
  }

  const notOnDay = ctx.selectedSlots.filter((s) => !ctx.daySlots.some((d) => d.id === s.id));
  for (const slot of notOnDay) add("SLOT_NOT_ON_DAY", `La ${slot.label} non è prevista in questo giorno.`);

  if (notOnDay.length === 0 && !areConsecutive(ctx.selectedSlots, ctx.daySlots)) {
    add("NOT_CONSECUTIVE", "Le ore selezionate devono essere consecutive.");
  }

  if (ctx.date === today) {
    for (const slot of ctx.selectedSlots) {
      if (slotStartInstant(ctx.date, slot.startTime) <= ctx.now) {
        add("SLOT_STARTED", `La ${slot.label} è già iniziata: non si può più prenotare.`);
      }
    }
  }

  return violations;
}

export type PendingReason = "APPROVAL" | "WEEKLY_LIMIT";

/**
 * Stato iniziale (SPEC §6.2): "in attesa" se l'aula richiede approvazione o se il docente
 * supera il limite settimanale. Staff e admin sono esenti da entrambi.
 */
export function initialBookingStatus(
  room: Pick<RoomRules, "requiresApproval">,
  actorRole: Role,
  overWeeklyLimit = false,
): BookingStatus {
  return pendingReason(room, actorRole, overWeeklyLimit) ? "PENDING" : "ACTIVE";
}

export function pendingReason(
  room: Pick<RoomRules, "requiresApproval">,
  actorRole: Role,
  overWeeklyLimit = false,
): PendingReason | null {
  if (isStaffOrAdmin(actorRole)) return null;
  if (room.requiresApproval) return "APPROVAL";
  return overWeeklyLimit ? "WEEKLY_LIMIT" : null;
}

/** Si può annullare una fascia fino al suo inizio (SPEC §6.4). */
export function canCancelSlot(date: string, startTime: string, now: Date = new Date()): boolean {
  return slotStartInstant(date, startTime) > now;
}

import { describe, expect, it } from "vitest";
import type { SlotInfo } from "@/lib/booking/calendar";
import {
  canCancelSlot,
  initialBookingStatus,
  validateSingleBooking,
  type SingleBookingContext,
} from "@/lib/booking/rules";
import { canActorBook, roomState } from "@/lib/booking/status";

const slot = (order: number, startTime: string, endTime: string): SlotInfo => ({
  id: `s${order}`,
  order,
  label: `${order}ª ora`,
  startTime,
  endTime,
  daysOfWeek: [1, 2, 3, 4, 5],
});
const DAY = [slot(1, "08:00", "08:55"), slot(2, "08:55", "09:50"), slot(3, "09:50", "10:45"), slot(4, "10:55", "11:50")];

// Mercoledì 16/12/2026 alle 09:00 di Roma (08:00 UTC).
const NOW = new Date("2026-12-16T08:00:00Z");

function ctx(overrides: Partial<SingleBookingContext> = {}): SingleBookingContext {
  return {
    now: NOW,
    date: "2026-12-17",
    selectedSlots: [DAY[2], DAY[3]],
    daySlots: DAY,
    room: { bookable: true, active: true, bookingPolicy: "ALL", requiresApproval: false },
    actorRole: "TEACHER",
    settings: { schoolYearStart: "2026-09-14", schoolYearEnd: "2027-08-31", singleBookingWindowDays: 60 },
    closure: null,
    ...overrides,
  };
}

const codes = (c: SingleBookingContext) => validateSingleBooking(c).map((v) => v.code);

describe("regole della prenotazione singola", () => {
  it("una prenotazione valida non ha violazioni", () => {
    expect(codes(ctx())).toEqual([]);
  });

  it("rifiuta le date passate", () => {
    expect(codes(ctx({ date: "2026-12-15" }))).toContain("PAST");
  });

  it("oggi rifiuta le fasce già iniziate e accetta le successive", () => {
    expect(codes(ctx({ date: "2026-12-16", selectedSlots: [DAY[1]] }))).toEqual(["SLOT_STARTED"]); // 2ª iniziata alle 08:55
    expect(codes(ctx({ date: "2026-12-16", selectedSlots: [DAY[2]] }))).toEqual([]); // 3ª alle 09:50
  });

  it("rifiuta oltre la finestra massima (60 giorni)", () => {
    expect(codes(ctx({ date: "2027-02-14" }))).toEqual([]); // esattamente 60 giorni
    expect(codes(ctx({ date: "2027-02-15" }))).toContain("TOO_FAR");
  });

  it("rifiuta le date fuori dall'anno scolastico", () => {
    const settings = { schoolYearStart: "2026-09-14", schoolYearEnd: "2026-12-31", singleBookingWindowDays: 60 };
    expect(codes(ctx({ date: "2027-01-08", settings }))).toContain("OUTSIDE_SCHOOL_YEAR");
  });

  it("rifiuta i giorni di chiusura", () => {
    const violations = validateSingleBooking(
      ctx({ closure: { startDate: "2026-12-17", endDate: "2026-12-17", reason: "Sciopero" } }),
    );
    expect(violations).toEqual([{ code: "CLOSED", message: "La scuola è chiusa in questa data: Sciopero." }]);
  });

  it("rifiuta le aule non prenotabili o disattivate", () => {
    expect(codes(ctx({ room: { ...ctx().room, bookable: false } }))).toContain("ROOM_NOT_BOOKABLE");
    expect(codes(ctx({ room: { ...ctx().room, active: false } }))).toContain("ROOM_NOT_BOOKABLE");
  });

  it("l'aula magna (STAFF_ONLY) è rifiutata al docente e accettata a staff e admin", () => {
    const room = { ...ctx().room, bookingPolicy: "STAFF_ONLY" as const };
    expect(codes(ctx({ room }))).toContain("ROOM_RESERVED");
    expect(codes(ctx({ room, actorRole: "STAFF" }))).toEqual([]);
    expect(codes(ctx({ room, actorRole: "ADMIN" }))).toEqual([]);
  });

  it("richiede almeno un'ora e ore consecutive", () => {
    expect(codes(ctx({ selectedSlots: [] }))).toContain("NO_SLOTS");
    expect(codes(ctx({ selectedSlots: [DAY[0], DAY[2]] }))).toContain("NOT_CONSECUTIVE");
  });

  it("rifiuta una fascia non prevista quel giorno", () => {
    const saturdayOnly = { ...slot(7, "13:40", "14:35"), id: "sab" };
    expect(codes(ctx({ selectedSlots: [saturdayOnly] }))).toContain("SLOT_NOT_ON_DAY");
  });
});

describe("stato iniziale e annullamento", () => {
  it("le aule con approvazione partono in attesa per i docenti, attive per staff e admin", () => {
    expect(initialBookingStatus({ requiresApproval: false }, "TEACHER")).toBe("ACTIVE");
    expect(initialBookingStatus({ requiresApproval: true }, "TEACHER")).toBe("PENDING");
    expect(initialBookingStatus({ requiresApproval: true }, "STAFF")).toBe("ACTIVE");
  });

  it("si annulla fino all'inizio della fascia", () => {
    expect(canCancelSlot("2026-12-16", "09:50", NOW)).toBe(true);
    expect(canCancelSlot("2026-12-16", "08:55", NOW)).toBe(false);
    expect(canCancelSlot("2026-12-16", "09:00", NOW)).toBe(false); // inizia proprio adesso
  });
});

describe("stato dell'aula", () => {
  const room = { bookable: true, active: true };

  it("libera, lezione, occupata, in attesa, non prenotabile", () => {
    expect(roomState({ room, booking: null, closed: false })).toBe("free");
    expect(roomState({ room, booking: { kind: "LESSON", status: "ACTIVE" }, closed: false })).toBe("lesson");
    expect(roomState({ room, booking: { kind: "BOOKING", status: "ACTIVE" }, closed: false })).toBe("busy");
    expect(roomState({ room, booking: { kind: "BOOKING", status: "PENDING" }, closed: false })).toBe("pending");
    expect(roomState({ room: { ...room, bookable: false }, booking: null, closed: false })).toBe("off");
    expect(roomState({ room, booking: null, closed: true })).toBe("off");
  });

  it("il pulsante Prenota compare solo sulle aule libere consentite al ruolo", () => {
    expect(canActorBook("free", "ALL", "TEACHER")).toBe(true);
    expect(canActorBook("busy", "ALL", "TEACHER")).toBe(false);
    expect(canActorBook("free", "STAFF_ONLY", "TEACHER")).toBe(false);
    expect(canActorBook("free", "STAFF_ONLY", "STAFF")).toBe(true);
  });
});

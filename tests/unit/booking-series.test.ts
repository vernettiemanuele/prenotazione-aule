import { describe, expect, it } from "vitest";
import { slotStartInstant, type SlotInfo } from "@/lib/booking/calendar";
import {
  classifyDates,
  occupancyKey,
  planSeries,
  seriesCancellation,
  validateSeries,
  weeklyDates,
  weeklyLabel,
} from "@/lib/booking/series";
import { formatInTimeZone } from "date-fns-tz";

const slot = (order: number, startTime: string, endTime: string, extra: Partial<SlotInfo> = {}): SlotInfo => ({
  id: `s${order}`,
  order,
  label: `${order}ª ora`,
  startTime,
  endTime,
  daysOfWeek: [1, 2, 3, 4, 5],
  ...extra,
});
const S1 = slot(1, "08:00", "08:55");
const S2 = slot(2, "08:55", "09:50");
const S3 = slot(3, "09:50", "10:45");
const S4 = slot(4, "10:55", "11:50");
const CHRISTMAS = { startDate: "2026-12-23", endDate: "2027-01-06", reason: "Vacanze di Natale" };

describe("occorrenze settimanali", () => {
  it("genera le date ogni sette giorni, estremi inclusi", () => {
    expect(weeklyDates("2026-12-01", "2026-12-22")).toEqual(["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"]);
    expect(weeklyDates("2026-12-01", "2026-12-21")).toHaveLength(3);
    expect(weeklyDates("2026-12-01", "2026-11-30")).toEqual([]);
  });

  it("salta le chiusure elencandole a parte", () => {
    const plan = planSeries({ startDate: "2026-12-15", endDate: "2027-01-12", slots: [S3, S4], closures: [CHRISTMAS] });
    // Il 22/12 precede la chiusura (dal 23/12): resta.
    expect(plan.dates).toEqual(["2026-12-15", "2026-12-22", "2027-01-12"]);
    expect(plan.skipped).toEqual([
      { date: "2026-12-29", reason: "Vacanze di Natale" },
      { date: "2027-01-05", reason: "Vacanze di Natale" },
    ]);
  });

  it("salta le date in cui una fascia non è valida (es. 6ª ora attiva solo da gennaio)", () => {
    const sixth = slot(6, "12:45", "13:40", { validFrom: "2027-01-07" });
    const plan = planSeries({ startDate: "2026-12-14", endDate: "2027-01-11", slots: [sixth], closures: [] });
    expect(plan.dates).toEqual(["2027-01-11"]);
    expect(plan.skipped.map((s) => s.date)).toEqual(["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"]);
  });

  it("a cavallo del cambio d'ora le occorrenze restano alla stessa ora di Roma", () => {
    const autumn = planSeries({ startDate: "2026-10-20", endDate: "2026-11-03", slots: [S1], closures: [] });
    const spring = planSeries({ startDate: "2027-03-23", endDate: "2027-04-06", slots: [S1], closures: [] });
    for (const date of [...autumn.dates, ...spring.dates]) {
      expect(formatInTimeZone(slotStartInstant(date, S1.startTime), "Europe/Rome", "HH:mm")).toBe("08:00");
    }
    // Ma l'istante UTC cambia: 06:00 in ora legale, 07:00 in ora solare.
    expect(slotStartInstant("2026-10-20", "08:00").getUTCHours()).toBe(6);
    expect(slotStartInstant("2026-11-03", "08:00").getUTCHours()).toBe(7);
  });

  it("etichetta in italiano", () => {
    expect(weeklyLabel(2)).toBe("ogni martedì");
  });
});

describe("conflitti", () => {
  it("una data è in conflitto anche se è occupata una sola delle fasce (prenotazione, attesa o lezione)", () => {
    const occupied = new Map([
      [occupancyKey("2027-01-12", "s4"), "prenotazione di Laura Bianchi"],
      [occupancyKey("2027-01-19", "s3"), "lezione 4A INF"],
      [occupancyKey("2027-01-26", "s3"), "richiesta in attesa"],
      [occupancyKey("2027-01-26", "s4"), "richiesta in attesa"],
      [occupancyKey("2027-02-02", "s1"), "altra fascia: non conta"],
    ]);
    const result = classifyDates(["2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02"], ["s3", "s4"], occupied);
    expect(result.free).toEqual(["2027-02-02"]);
    expect(result.conflicts.map((c) => [c.date, c.items.length])).toEqual([
      ["2027-01-12", 1],
      ["2027-01-19", 1],
      ["2027-01-26", 2],
    ]);
  });
});

describe("regole della serie", () => {
  const base = {
    now: new Date("2026-12-16T07:00:00Z"), // mercoledì 16/12, 08:00
    date: "2026-12-17",
    endDate: "2027-06-09",
    selectedSlots: [S3, S4],
    daySlots: [S1, S2, S3, S4],
    room: { bookable: true, active: true, bookingPolicy: "ALL" as const, requiresApproval: false },
    actorRole: "TEACHER" as const,
    settings: { schoolYearStart: "2026-09-14", schoolYearEnd: "2027-08-31", singleBookingWindowDays: 60 },
  };
  const codes = (o: Partial<typeof base> = {}) => validateSeries({ ...base, ...o }).map((v) => v.code);

  it("ammette una serie fino a fine lezioni, oltre i 60 giorni", () => {
    expect(codes()).toEqual([]);
  });

  it("non oltre la fine dell'anno scolastico, né con fine prima dell'inizio", () => {
    expect(codes({ endDate: "2027-09-01" })).toEqual(["OUTSIDE_SCHOOL_YEAR"]);
    expect(codes({ endDate: "2026-12-10" })).toEqual(["END_BEFORE_START"]);
  });

  it("niente passato, aule riservate o ore non consecutive", () => {
    expect(codes({ date: "2026-12-15" })).toContain("PAST");
    expect(codes({ room: { ...base.room, bookingPolicy: "STAFF_ONLY" as never } })).toContain("ROOM_RESERVED");
    expect(codes({ selectedSlots: [S1, S3] })).toContain("NOT_CONSECUTIVE");
  });
});

describe("annullamento di una serie", () => {
  const rows = [
    { id: "a3", date: "2027-01-12", status: "ACTIVE", timeSlot: { startTime: "09:50" } },
    { id: "a4", date: "2027-01-12", status: "ACTIVE", timeSlot: { startTime: "10:55" } },
    { id: "b3", date: "2027-01-19", status: "ACTIVE", timeSlot: { startTime: "09:50" } },
    { id: "b4", date: "2027-01-19", status: "CANCELLED", timeSlot: { startTime: "10:55" } },
    { id: "c3", date: "2027-01-26", status: "ACTIVE", timeSlot: { startTime: "09:50" } },
    { id: "c4", date: "2027-01-26", status: "ACTIVE", timeSlot: { startTime: "10:55" } },
  ];
  const common = { rows, seriesStartDate: "2027-01-12", seriesEndDate: "2027-01-26" };
  const before = new Date("2027-01-01T08:00:00Z");

  it("solo questa occorrenza: le altre restano", () => {
    expect(seriesCancellation({ ...common, mode: "one", pivotDate: "2027-01-19", now: before })).toEqual({
      ids: ["b3"],
      newEndDate: null,
      seriesCancelled: false,
    });
  });

  it("questa e le successive: la serie si chiude al giorno prima", () => {
    expect(seriesCancellation({ ...common, mode: "following", pivotDate: "2027-01-19", now: before })).toEqual({
      ids: ["b3", "c3", "c4"],
      newEndDate: "2027-01-18",
      seriesCancelled: false,
    });
    // Dalla prima occorrenza: equivale ad annullare tutto.
    expect(seriesCancellation({ ...common, mode: "following", pivotDate: "2027-01-12", now: before }).seriesCancelled).toBe(
      true,
    );
  });

  it("tutta la serie: solo le occorrenze non ancora iniziate", () => {
    // 19/01 alle 10:00 di Roma: 12/01 è passato, la 3ª del 19 è iniziata.
    const during = new Date("2027-01-19T09:00:00Z");
    expect(seriesCancellation({ ...common, mode: "all", pivotDate: "2027-01-19", now: during })).toEqual({
      ids: ["c3", "c4"],
      newEndDate: null,
      seriesCancelled: true,
    });
  });
});

import { describe, expect, it } from "vitest";
import {
  addDays,
  areConsecutive,
  closureOn,
  currentOrNextSlot,
  daysBetween,
  formatLongDateIt,
  isoWeekday,
  isSlotActiveOn,
  parseDaysOfWeek,
  slotStartInstant,
  slotsForDate,
  type SlotInfo,
} from "@/lib/booking/calendar";
import { formatSlotRange, formatTimeRange, groupBookings } from "@/lib/booking/grouping";

const WEEKDAYS = [1, 2, 3, 4, 5];
const slot = (order: number, startTime: string, endTime: string, extra: Partial<SlotInfo> = {}): SlotInfo => ({
  id: `s${order}`,
  order,
  label: `${order}ª ora`,
  startTime,
  endTime,
  daysOfWeek: WEEKDAYS,
  ...extra,
});
const SLOTS = [
  slot(1, "08:00", "08:55"),
  slot(2, "08:55", "09:50"),
  slot(3, "09:50", "10:45"),
  slot(4, "10:55", "11:50"),
];

describe("giorni di calendario", () => {
  it("giorno della settimana ISO", () => {
    expect(isoWeekday("2026-12-14")).toBe(1); // lunedì
    expect(isoWeekday("2026-12-20")).toBe(7); // domenica
  });

  it("somma e differenza di giorni, anche a cavallo di mesi, anni e cambio d'ora", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29"); // ora legale il 28/03
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26"); // ora solare il 25/10
    expect(daysBetween("2026-12-16", "2027-02-14")).toBe(60);
  });

  it("data estesa in italiano", () => {
    expect(formatLongDateIt("2026-12-15")).toBe("martedì 15 dicembre 2026");
  });
});

describe("inizio delle fasce nell'ora di Roma (cambio ora legale/solare)", () => {
  it("in ora legale le 08:00 sono le 06:00 UTC", () => {
    expect(slotStartInstant("2026-10-23", "08:00").toISOString()).toBe("2026-10-23T06:00:00.000Z");
  });

  it("dopo il passaggio all'ora solare (25/10/2026) le 08:00 sono le 07:00 UTC", () => {
    expect(slotStartInstant("2026-10-26", "08:00").toISOString()).toBe("2026-10-26T07:00:00.000Z");
  });

  it("dopo il passaggio all'ora legale (28/03/2027) le 08:00 tornano alle 06:00 UTC", () => {
    expect(slotStartInstant("2027-03-26", "08:00").toISOString()).toBe("2027-03-26T07:00:00.000Z");
    expect(slotStartInstant("2027-03-29", "08:00").toISOString()).toBe("2027-03-29T06:00:00.000Z");
  });
});

describe("fasce orarie", () => {
  it("una fascia vale solo nei suoi giorni e nel suo periodo di validità", () => {
    expect(isSlotActiveOn(slot(1, "08:00", "08:55"), "2026-12-19")).toBe(false); // sabato
    const limited = slot(6, "12:45", "13:40", { validFrom: "2027-01-07", validUntil: "2027-05-31" });
    expect(isSlotActiveOn(limited, "2026-12-15")).toBe(false);
    expect(isSlotActiveOn(limited, "2027-02-02")).toBe(true);
    expect(isSlotActiveOn(limited, "2027-06-01")).toBe(false);
  });

  it("le fasce del giorno sono in ordine; nel weekend non ce ne sono", () => {
    expect(slotsForDate([...SLOTS].reverse(), "2026-12-15").map((s) => s.order)).toEqual([1, 2, 3, 4]);
    expect(slotsForDate(SLOTS, "2026-12-20")).toEqual([]);
  });

  it("le fasce consecutive sono adiacenti per ordine, anche se tra le due c'è l'intervallo", () => {
    expect(areConsecutive([SLOTS[2], SLOTS[3]], SLOTS)).toBe(true); // 3ª e 4ª
    expect(areConsecutive([SLOTS[3], SLOTS[2]], SLOTS)).toBe(true);
    expect(areConsecutive([SLOTS[0], SLOTS[2]], SLOTS)).toBe(false);
    expect(areConsecutive([SLOTS[0]], SLOTS)).toBe(true);
  });

  it("propone la fascia in corso o la prossima, oggi; la prima, negli altri giorni", () => {
    const at = (iso: string) => new Date(iso);
    // 15/12/2026 alle 09:10 di Roma (08:10 UTC): 2ª ora in corso.
    expect(currentOrNextSlot(SLOTS, "2026-12-15", at("2026-12-15T08:10:00Z"))?.order).toBe(2);
    // Durante l'intervallo (10:50) si propone la 4ª.
    expect(currentOrNextSlot(SLOTS, "2026-12-15", at("2026-12-15T09:50:00Z"))?.order).toBe(4);
    // A giornata finita resta l'ultima.
    expect(currentOrNextSlot(SLOTS, "2026-12-15", at("2026-12-15T15:00:00Z"))?.order).toBe(4);
    expect(currentOrNextSlot(SLOTS, "2026-12-16", at("2026-12-15T15:00:00Z"))?.order).toBe(1);
    expect(currentOrNextSlot([], "2026-12-15")).toBeNull();
  });

  it("legge i giorni della settimana dal JSON scartando i valori non validi", () => {
    expect(parseDaysOfWeek([1, 2, 3, 4, 5])).toEqual([1, 2, 3, 4, 5]);
    expect(parseDaysOfWeek([0, 1, "2", 8, 6.5])).toEqual([1]);
    expect(parseDaysOfWeek(null)).toEqual([]);
  });
});

describe("chiusure", () => {
  const closures = [{ startDate: "2026-12-23", endDate: "2027-01-06", reason: "Vacanze di Natale" }];
  it("trova la chiusura che comprende la data, estremi inclusi", () => {
    expect(closureOn(closures, "2026-12-23")?.reason).toBe("Vacanze di Natale");
    expect(closureOn(closures, "2027-01-06")).not.toBeNull();
    expect(closureOn(closures, "2027-01-07")).toBeNull();
  });
});

describe("raggruppamento delle prenotazioni", () => {
  const row = (id: string, batchId: string | null, date: string, s: SlotInfo) => ({ id, batchId, date, timeSlot: s });

  it("unisce le ore prenotate insieme e ordina per data e ora", () => {
    const groups = groupBookings([
      row("a", "b1", "2026-12-17", SLOTS[3]),
      row("b", "b1", "2026-12-17", SLOTS[2]),
      row("c", null, "2026-12-16", SLOTS[0]),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["c", "b1"]);
    expect(groups[1].rows.map((r) => r.id)).toEqual(["b", "a"]);
    expect(formatSlotRange(groups[1].first.timeSlot, groups[1].last.timeSlot)).toBe("3ª–4ª ora");
    expect(formatTimeRange(groups[1].first.timeSlot, groups[1].last.timeSlot)).toBe("09:50–11:50");
    expect(formatSlotRange(groups[0].first.timeSlot, groups[0].last.timeSlot)).toBe("1ª ora");
  });
});

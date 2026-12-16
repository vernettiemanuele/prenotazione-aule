import { describe, expect, it } from "vitest";
import type { SlotInfo } from "@/lib/booking/calendar";
import {
  firstWeekdayOnOrAfter,
  lessonDates,
  normalizeClassName,
  parseSlotOrder,
  parseTimetableCsv,
  parseWeekday,
  replacementEffect,
  type TimetableLookups,
} from "@/lib/booking/timetable";

const slot = (order: number, startTime: string, extra: Partial<SlotInfo> = {}): SlotInfo => ({
  id: `s${order}`,
  order,
  label: `${order}ª ora`,
  startTime,
  endTime: "00:00",
  daysOfWeek: [1, 2, 3, 4, 5],
  ...extra,
});

const lookups: TimetableLookups = {
  rooms: new Map([
    ["01SI", { id: "r1" }],
    ["79L1", { id: "r2" }],
  ]),
  slots: [slot(1, "08:00"), slot(2, "08:55"), slot(6, "12:45", { daysOfWeek: [1, 2, 3] })],
  users: new Map([
    ["m.rossi", { id: "u1" }],
    ["laura.bianchi@esempio.invalid", { id: "u2" }],
  ]),
  classes: new Map([["4A INF", { id: "c1", name: "4A INF" }]]),
};

describe("campi del CSV", () => {
  it("giorni, fasce e nomi delle classi", () => {
    expect(["lun", "Martedì", "MER", "gio", "venerdi", "3"].map(parseWeekday)).toEqual([1, 2, 3, 4, 5, 3]);
    expect(parseWeekday("domenica")).toBeNull();
    expect(["3", "3ª ora", "3a", "12° ora", "terza"].map(parseSlotOrder)).toEqual([3, 3, 3, 12, null]);
    expect(normalizeClassName("  4a   inf ")).toBe("4A INF");
  });
});

describe("import CSV dell'orario", () => {
  it("righe valide, intestazione, commenti, classi nuove e docente per email", () => {
    const csv = [
      "aula;giorno;fascia;classe;docente",
      "# commento",
      "01SI;lun;1;4a inf;m.rossi",
      "",
      "01si;Lunedì;2ª ora;3B CHI;laura.bianchi@esempio.invalid",
    ].join("\r\n");
    const result = parseTimetableCsv(csv, lookups);
    expect(result.errors).toEqual([]);
    expect(result.newClasses).toEqual(["3B CHI"]);
    expect(result.lessons).toEqual([
      { line: 3, roomId: "r1", weekday: 1, slotId: "s1", className: "4A INF", classId: "c1", teacherId: "u1" },
      { line: 5, roomId: "r1", weekday: 1, slotId: "s2", className: "3B CHI", classId: null, teacherId: "u2" },
    ]);
  });

  it("segnala le righe in errore con il numero di riga", () => {
    const csv = [
      "99XX;lun;1;4A INF;m.rossi",
      "01SI;dom;1;4A INF;m.rossi",
      "01SI;lun;9;4A INF;m.rossi",
      "01SI;gio;6;4A INF;m.rossi",
      "01SI;lun;1;4A INF;sconosciuto",
      "01SI;lun;1",
      "79L1;mar;1;4A INF;m.rossi",
      "79L1;mar;1ª ora;5A INF;m.rossi",
    ].join("\n");
    const { errors, lessons } = parseTimetableCsv(csv, lookups);
    expect(errors).toEqual([
      { line: 1, message: 'aula "99XX" non trovata' },
      { line: 2, message: 'giorno "dom" non valido (lun…ven)' },
      { line: 3, message: 'fascia "9" non trovata' },
      { line: 4, message: "la 6ª ora non è prevista in quel giorno" },
      { line: 5, message: 'docente "sconosciuto" non trovato' },
      { line: 6, message: "servono 5 campi (aula;giorno;fascia;classe;docente), trovati 3" },
      { line: 8, message: "aula, giorno e fascia già presenti alla riga 7" },
    ]);
    expect(lessons.map((l) => l.line)).toEqual([7]);
  });

  it("accetta anche la virgola come separatore", () => {
    expect(parseTimetableCsv("01SI,lun,1,4A INF,m.rossi", lookups).lessons).toHaveLength(1);
  });
});

describe("date delle lezioni", () => {
  it("parte dal primo giorno utile e salta le chiusure", () => {
    expect(firstWeekdayOnOrAfter("2026-12-16", 1)).toBe("2026-12-21");
    expect(firstWeekdayOnOrAfter("2026-12-21", 1)).toBe("2026-12-21");
    const result = lessonDates({
      weekday: 1,
      slot: slot(1, "08:00"),
      fromDate: "2026-12-16",
      endDate: "2027-01-18",
      closures: [{ startDate: "2026-12-23", endDate: "2027-01-06", reason: "Natale" }],
    });
    expect(result).toEqual({ startDate: "2026-12-21", dates: ["2026-12-21", "2027-01-11", "2027-01-18"] });
  });
});

describe("sostituzione dell'orario da una data", () => {
  it("le lezioni in corso finiscono il giorno prima, quelle future si annullano, le concluse restano", () => {
    const from = "2027-01-11";
    expect(replacementEffect({ id: "a", startDate: "2026-09-14", endDate: "2027-06-09" }, from)).toEqual({
      action: "end",
      newEndDate: "2027-01-10",
    });
    expect(replacementEffect({ id: "b", startDate: "2027-02-01", endDate: "2027-06-09" }, from)).toEqual({ action: "cancel" });
    expect(replacementEffect({ id: "c", startDate: "2026-09-14", endDate: "2026-12-22" }, from)).toEqual({ action: "keep" });
  });
});

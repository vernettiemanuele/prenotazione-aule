import { describe, expect, it } from "vitest";
import { hoursByWeek, isRequestExpired, weekStart, weeksOverLimit } from "@/lib/booking/limits";
import { initialBookingStatus, pendingReason } from "@/lib/booking/rules";

describe("settimane", () => {
  it("la settimana parte dal lunedì", () => {
    expect(weekStart("2027-01-11")).toBe("2027-01-11"); // lunedì
    expect(weekStart("2027-01-15")).toBe("2027-01-11"); // venerdì
    expect(weekStart("2027-01-17")).toBe("2027-01-11"); // domenica
    expect(weekStart("2027-03-29")).toBe("2027-03-29"); // dopo il cambio dell'ora legale
    expect(weekStart("2027-01-01")).toBe("2026-12-28"); // a cavallo dell'anno
  });

  it("conta le ore per settimana", () => {
    expect(hoursByWeek(["2027-01-12", "2027-01-14", "2027-01-19"], 2)).toEqual(
      new Map([
        ["2027-01-11", 4],
        ["2027-01-18", 2],
      ]),
    );
  });
});

describe("limite settimanale", () => {
  const existing = new Map([["2027-01-11", 3]]);

  it("nessun limite configurato: mai superato", () => {
    expect(weeksOverLimit(null, existing, new Map([["2027-01-11", 50]]))).toEqual([]);
    expect(weeksOverLimit(undefined, existing, new Map([["2027-01-11", 50]]))).toEqual([]);
  });

  it("raggiungere il limite è ammesso, superarlo no", () => {
    expect(weeksOverLimit(4, existing, new Map([["2027-01-11", 1]]))).toEqual([]);
    expect(weeksOverLimit(4, existing, new Map([["2027-01-11", 2]]))).toEqual(["2027-01-11"]);
  });

  it("per le ricorrenti conta ogni settimana della serie", () => {
    const added = hoursByWeek(["2027-01-12", "2027-01-19", "2027-01-26"], 2);
    expect(weeksOverLimit(4, existing, added)).toEqual(["2027-01-11"]);
    expect(weeksOverLimit(1, new Map(), added)).toEqual(["2027-01-11", "2027-01-18", "2027-01-25"]);
  });

  it("limite zero: ogni prenotazione va approvata", () => {
    expect(weeksOverLimit(0, new Map(), new Map([["2027-01-11", 1]]))).toEqual(["2027-01-11"]);
  });
});

describe("stato iniziale", () => {
  it("aula con approvazione o limite superato: in attesa; staff e admin esenti", () => {
    expect(initialBookingStatus({ requiresApproval: false }, "TEACHER", true)).toBe("PENDING");
    expect(pendingReason({ requiresApproval: false }, "TEACHER", true)).toBe("WEEKLY_LIMIT");
    expect(pendingReason({ requiresApproval: true }, "TEACHER", true)).toBe("APPROVAL");
    expect(pendingReason({ requiresApproval: false }, "TEACHER", false)).toBeNull();
    expect(initialBookingStatus({ requiresApproval: true }, "STAFF", true)).toBe("ACTIVE");
    expect(initialBookingStatus({ requiresApproval: false }, "ADMIN", true)).toBe("ACTIVE");
  });
});

describe("scadenza delle richieste", () => {
  it("decade all'inizio della fascia, ora di Roma", () => {
    // 12/01/2027 08:50 a Roma = 07:50 UTC (ora solare)
    expect(isRequestExpired("2027-01-12", "08:50", new Date("2027-01-12T07:49:59Z"))).toBe(false);
    expect(isRequestExpired("2027-01-12", "08:50", new Date("2027-01-12T07:50:00Z"))).toBe(true);
    // 12/04/2027 08:50 a Roma = 06:50 UTC (ora legale)
    expect(isRequestExpired("2027-04-12", "08:50", new Date("2027-04-12T06:49:00Z"))).toBe(false);
    expect(isRequestExpired("2027-04-12", "08:50", new Date("2027-04-12T06:50:00Z"))).toBe(true);
  });
});

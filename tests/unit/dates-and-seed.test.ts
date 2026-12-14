import { describe, expect, it } from "vitest";
import { formatDateIt, formatDateTimeIt, isIsoDate, todayInRome } from "@/lib/dates";
import { BUILDINGS, CLOSURES, SETTINGS, TIME_SLOTS } from "@/prisma/seed-data";

describe("date", () => {
  it("formatta le date in gg/mm/aaaa", () => {
    expect(formatDateIt("2027-06-09")).toBe("09/06/2027");
    expect(() => formatDateIt("2027-02-30")).toThrow();
  });

  it("riconosce le date ISO valide", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("9/6/2027")).toBe(false);
  });

  it("'oggi' è calcolato nel fuso di Roma, non in UTC", () => {
    // 23:30 UTC del 31/12 è già l'1/1 a Roma (UTC+1 in inverno).
    expect(todayInRome(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    // 22:30 UTC del 30/06 è già l'1/7 a Roma (UTC+2 in estate).
    expect(todayInRome(new Date("2027-06-30T22:30:00Z"))).toBe("2027-07-01");
  });

  it("formatta gli istanti nell'ora di Roma, anche a cavallo del cambio d'ora", () => {
    expect(formatDateTimeIt(new Date("2026-10-24T08:00:00Z"))).toBe("24/10/2026 10:00"); // ora legale
    expect(formatDateTimeIt(new Date("2026-10-26T08:00:00Z"))).toBe("26/10/2026 09:00"); // ora solare
  });
});

describe("dati di seed", () => {
  const rooms = BUILDINGS.flatMap((b) => b.floors.flatMap((f) => f.rooms.map((r) => ({ ...r, floor: f }))));

  it("contiene le 84 aule della planimetria con codici univoci", () => {
    const codes = rooms.map((r) => r.code);
    expect(codes).toHaveLength(84);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("l'aula magna è riservata allo staff", () => {
    expect(rooms.find((r) => r.code === "14ST")?.bookingPolicy).toBe("STAFF_ONLY");
  });

  it("ogni aula sta dentro la griglia del suo piano e non si sovrappone alle altre", () => {
    for (const building of BUILDINGS) {
      for (const floor of building.floors) {
        const [gw, gh] = floor.grid;
        for (const room of floor.rooms) {
          const [x, y, w, h] = room.map;
          expect(x >= 0 && y >= 0 && x + w <= gw && y + h <= gh, `${room.code} fuori griglia`).toBe(true);
        }
        for (const [i, a] of floor.rooms.entries()) {
          for (const b of floor.rooms.slice(i + 1)) {
            const [ax, ay, aw, ah] = a.map;
            const [bx, by, bw, bh] = b.map;
            const overlap = ax < bx + bw && bx < ax + aw && ay < by + bh && by < ay + ah;
            expect(overlap, `${a.code} si sovrappone a ${b.code}`).toBe(false);
          }
        }
      }
    }
  });

  it("le fasce orarie sono ordinate e non si sovrappongono", () => {
    for (const [i, slot] of TIME_SLOTS.entries()) {
      expect(slot.startTime < slot.endTime).toBe(true);
      if (i > 0) expect(TIME_SLOTS[i - 1].endTime <= slot.startTime).toBe(true);
    }
  });

  it("le date dell'anno scolastico e delle chiusure sono coerenti", () => {
    expect(SETTINGS.schoolYearStart < SETTINGS.lastLessonDay).toBe(true);
    expect(SETTINGS.lastLessonDay <= SETTINGS.schoolYearEnd).toBe(true);
    for (const closure of CLOSURES) {
      expect(isIsoDate(closure.startDate) && isIsoDate(closure.endDate)).toBe(true);
      expect(closure.startDate <= closure.endDate).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import { minimumGrid, overlappingRooms, placementErrors, rectsOverlap, roomRect } from "@/lib/map";
import { schoolWeekOf } from "@/lib/booking/calendar";

const r = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });

describe("mappa", () => {
  it("un'aula è posizionata solo se ha tutte e quattro le coordinate", () => {
    expect(roomRect({ mapX: 1, mapY: 2, mapWidth: 3, mapHeight: 4 })).toEqual(r(1, 2, 3, 4));
    expect(roomRect({ mapX: 1, mapY: null, mapWidth: 3, mapHeight: 4 })).toBeNull();
  });

  it("sovrapposizione: toccarsi sul bordo è ammesso", () => {
    expect(rectsOverlap(r(0, 0, 2, 2), r(1, 1, 2, 2))).toBe(true);
    expect(rectsOverlap(r(0, 0, 2, 2), r(2, 0, 2, 2))).toBe(false);
    expect(rectsOverlap(r(0, 0, 2, 2), r(0, 2, 2, 2))).toBe(false);
    expect(rectsOverlap(r(0, 0, 10, 10), r(3, 3, 1, 1))).toBe(true);
  });

  it("controlla i limiti della griglia", () => {
    const grid = { width: 10, height: 5 };
    expect(placementErrors(r(0, 0, 10, 5), grid)).toEqual([]);
    expect(placementErrors(r(8, 0, 3, 1), grid)).toEqual(["L'aula esce dalla griglia a destra (larghezza del piano: 10)."]);
    expect(placementErrors(r(-1, 4, 0, 2), grid)).toEqual([
      "X e Y non possono essere negativi.",
      "Larghezza e altezza devono essere almeno 1.",
      "L'aula esce dalla griglia in basso (altezza del piano: 5).",
    ]);
    expect(placementErrors(r(1.5, 0, 1, 1), grid)).toEqual(["Le coordinate devono essere numeri interi."]);
  });

  it("trova le aule sovrapposte, esclusa sé stessa", () => {
    const rooms = [
      { id: "a", code: "01", rect: r(0, 0, 2, 2) },
      { id: "b", code: "02", rect: r(2, 0, 2, 2) },
    ];
    expect(overlappingRooms(r(1, 0, 2, 1), rooms).map((o) => o.code)).toEqual(["01", "02"]);
    expect(overlappingRooms(r(0, 0, 2, 2), rooms, "a")).toEqual([]);
  });

  it("griglia minima che contiene le aule", () => {
    expect(minimumGrid([{ id: "a", code: "01", rect: r(3, 1, 4, 2) }])).toEqual({ width: 7, height: 3 });
    expect(minimumGrid([])).toEqual({ width: 1, height: 1 });
  });
});

describe("settimana scolastica", () => {
  it("da lunedì a venerdì, anche partendo dalla domenica", () => {
    expect(schoolWeekOf("2027-01-14")).toEqual(["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"]);
    expect(schoolWeekOf("2027-01-17")).toEqual(["2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"]);
  });
});

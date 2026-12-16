// Orario curricolare sul DB: import CSV, conflitti con le prenotazioni, sostituzione da una data,
// modifica di singole celle, permessi.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";
import { seedBookingFixture, type FixtureIds } from "../support/booking-fixture";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let timetable: typeof import("@/lib/server/timetable-service");
let single: typeof import("@/lib/server/booking-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let ids: FixtureIds;

const NOW = new Date("2026-12-16T07:00:00Z"); // mercoledì 16/12/2026
const FROM = "2027-01-11"; // lunedì
const staff = () => ({ id: ids.staff, role: "STAFF" as const });

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  timetable = await import("@/lib/server/timetable-service");
  single = await import("@/lib/server/booking-service");
  ({ BookingError } = await import("@/lib/booking/errors"));
  ids = await seedBookingFixture(prisma);
  await prisma.user.update({ where: { id: ids.bianchi }, data: { email: "laura.bianchi@esempio.invalid" } });
  await prisma.schoolClass.create({ data: { name: "4A INF" } });
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.booking.deleteMany();
  await prisma.bookingSeries.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.schoolClass.deleteMany({ where: { name: { not: "4A INF" } } });
});

async function importCsv(csv: string, fromDate = FROM, reason?: string) {
  const parsed = await timetable.parseTimetableImport(csv);
  expect(parsed.errors).toEqual([]);
  const change = { fromDate, scope: { kind: "all" as const }, lessons: parsed.lessons };
  const preview = await timetable.previewTimetableChange(staff(), change, NOW);
  const result = await timetable.applyTimetableChange(staff(), change, { reason, source: "import" }, NOW);
  return { preview, result };
}

async function errorOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  return error as InstanceType<typeof BookingError>;
}

describe("import CSV", () => {
  it("righe valide e in errore vengono distinte con il numero di riga", async () => {
    const parsed = await timetable.parseTimetableImport(
      ["aula;giorno;fascia;classe;docente", "L1;lun;1;4A INF;m.rossi", "XX;lun;1;4A INF;m.rossi", "L1;mar;2;5B INF;nessuno"].join("\n"),
    );
    expect(parsed.lessons.map((l) => l.lines)).toEqual([[2]]);
    expect(parsed.errors.map((e) => e.line)).toEqual([3, 4]);
  });

  it("crea una serie LESSON per cella, con le date fino a fine lezioni e le classi mancanti", async () => {
    const { preview, result } = await importCsv(
      ["L1;lun;1;4A INF;m.rossi", "L1;lun;2;3b chi;laura.bianchi@esempio.invalid"].join("\n"),
    );
    expect(preview).toMatchObject({ fromDate: FROM, created: 2, replaced: 0, newClasses: ["3B CHI"], conflicts: [] });
    expect(result).toMatchObject({ created: 2, newClasses: ["3B CHI"] });
    const series = await prisma.bookingSeries.findMany({ include: { timeSlots: true, schoolClass: true } });
    expect(series).toHaveLength(2);
    expect(series.every((s) => s.kind === "LESSON" && s.timeSlots.length === 1 && s.endDate === "2027-06-09")).toBe(true);
    expect(series.map((s) => s.schoolClass?.name).sort()).toEqual(["3B CHI", "4A INF"]);
    const rows = await prisma.booking.findMany({ where: { seriesId: series[0].id }, orderBy: { date: "asc" } });
    expect(rows[0].date).toBe(FROM);
    expect(rows.every((r) => r.kind === "LESSON" && r.status === "ACTIVE")).toBe(true);
    expect(await prisma.auditLog.count({ where: { action: "LESSONS_IMPORTED" } })).toBe(1);
  });

  it("segnala le prenotazioni in conflitto e le annulla in blocco solo con un motivo", async () => {
    await single.createSingleBooking(
      { id: ids.bianchi, role: "TEACHER" },
      { roomId: ids.lab, date: "2027-01-18", timeSlotIds: [ids.s1], purpose: "Verifica" },
      NOW,
    );
    const parsed = await timetable.parseTimetableImport("L1;lun;1;4A INF;m.rossi");
    const change = { fromDate: FROM, scope: { kind: "all" as const }, lessons: parsed.lessons };
    const preview = await timetable.previewTimetableChange(staff(), change, NOW);
    expect(preview.conflicts).toMatchObject([{ date: "2027-01-18", roomCode: "L1", description: "prenotazione di Laura Bianchi — Verifica" }]);

    expect((await errorOf(timetable.applyTimetableChange(staff(), change, { source: "import" }, NOW))).code).toBe("VALIDATION");
    await timetable.applyTimetableChange(staff(), change, { source: "import", reason: "Nuovo orario" }, NOW);
    const booking = await prisma.booking.findFirstOrThrow({ where: { kind: "BOOKING" } });
    expect(booking).toMatchObject({ status: "CANCELLED", cancellationReason: "Nuovo orario", cancelledById: ids.staff });
    expect(await prisma.booking.count({ where: { date: "2027-01-18", kind: "LESSON", status: "ACTIVE" } })).toBe(1);
  });

  it("un nuovo import sostituisce l'orario dalla data indicata; le lezioni precedenti restano", async () => {
    await importCsv("L1;lun;1;4A INF;m.rossi");
    await importCsv("L1;mar;3;4A INF;l.bianchi", "2027-02-01");

    const old = await prisma.bookingSeries.findFirstOrThrow({ where: { weekday: 1 } });
    expect(old.endDate).toBe("2027-01-31");
    expect(await prisma.booking.count({ where: { seriesId: old.id, status: "ACTIVE" } })).toBe(3); // 11, 18, 25 gennaio
    expect(await prisma.booking.count({ where: { seriesId: old.id, status: "ACTIVE", date: { gte: "2027-02-01" } } })).toBe(0);
    const added = await prisma.bookingSeries.findFirstOrThrow({ where: { weekday: 2 } });
    expect(added).toMatchObject({ startDate: "2027-02-02", ownerId: ids.bianchi });
  });
});

describe("lezioni abbinate e in compresenza", () => {
  it("una cella con due classi e tre docenti: classNote, materia e docenti in compresenza", async () => {
    await importCsv(
      ["aula;giorno;fascia;classe;docente;materia", "L1;mar;1;4A INF + 1A ROB;l.bianchi, m.rossi, staff;FISICA", "LC;mer;2;;m.rossi;SICUREZZA"].join("\n"),
    );
    const physics = await prisma.bookingSeries.findFirstOrThrow({ where: { weekday: 2 }, include: { coTeachers: true } });
    expect(physics).toMatchObject({ classId: null, classNote: "4A INF + 1A ROB", purpose: "FISICA", ownerId: ids.bianchi });
    expect(physics.coTeachers.map((t) => t.id).sort()).toEqual([ids.rossi, ids.staff].sort());
    expect(await prisma.schoolClass.findUnique({ where: { name: "1A ROB" } })).toMatchObject({ year: 1, track: "ROB" });
    const row = await prisma.booking.findFirstOrThrow({ where: { seriesId: physics.id } });
    expect(row).toMatchObject({ classNote: "4A INF + 1A ROB", purpose: "FISICA" });
    const noClass = await prisma.bookingSeries.findFirstOrThrow({ where: { weekday: 3 } });
    expect(noClass).toMatchObject({ classId: null, classNote: null, purpose: "SICUREZZA" });
  });
});

describe("editor a griglia", () => {
  it("modifica solo le celle selezionate", async () => {
    await importCsv(["L1;lun;1;4A INF;m.rossi", "L1;lun;2;4A INF;m.rossi"].join("\n"));
    const cell = { roomId: ids.lab, weekday: 1, slotId: ids.s2 };
    // Libera la 2ª ora del lunedì.
    await timetable.applyTimetableChange(staff(), { fromDate: FROM, scope: { kind: "cells", cells: [cell] }, lessons: [] }, { source: "grid" }, NOW);
    const active = await prisma.bookingSeries.findMany({ where: { status: "ACTIVE" }, include: { timeSlots: true } });
    expect(active.map((s) => s.timeSlots[0].id)).toEqual([ids.s1]);
    // Riassegna la cella a un'altra classe.
    await timetable.applyTimetableChange(
      staff(),
      { fromDate: FROM, scope: { kind: "cells", cells: [cell] }, lessons: [{ ...cell, classNames: ["5a inf"], teacherIds: [ids.bianchi], subject: null }] },
      { source: "grid" },
      NOW,
    );
    expect(await prisma.schoolClass.count({ where: { name: "5A INF" } })).toBe(1);
    expect(await prisma.bookingSeries.count({ where: { status: "ACTIVE" } })).toBe(2);
  });

  it("i docenti non gestiscono l'orario e non si modifica il passato", async () => {
    const change = { fromDate: FROM, scope: { kind: "all" as const }, lessons: [] };
    expect((await errorOf(timetable.previewTimetableChange({ id: ids.rossi, role: "TEACHER" }, change, NOW))).code).toBe("FORBIDDEN");
    expect((await errorOf(timetable.previewTimetableChange(staff(), { ...change, fromDate: "2026-12-16" }, NOW))).code).toBe("VALIDATION");
  });
});

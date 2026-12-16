// Prenotazioni ricorrenti sul DB: riepilogo dei conflitti, creazione delle sole date libere,
// chiusure saltate, annullamenti parziali, permessi.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";
import { seedBookingFixture, type FixtureIds } from "../support/booking-fixture";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let series: typeof import("@/lib/server/series-service");
let single: typeof import("@/lib/server/booking-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let ids: FixtureIds;

// Mercoledì 16/12/2026, 08:00 a Roma. Serie del martedì dal 12/01 al 09/02/2027 (5 date).
const NOW = new Date("2026-12-16T07:00:00Z");
const START = "2027-01-12";
const END = "2027-02-09";

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  series = await import("@/lib/server/series-service");
  single = await import("@/lib/server/booking-service");
  ({ BookingError } = await import("@/lib/booking/errors"));
  ids = await seedBookingFixture(prisma);
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.booking.deleteMany();
  await prisma.bookingSeries.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.closureDay.deleteMany();
});

const input = (extra: object = {}) => ({
  roomId: ids.lab,
  date: START,
  endDate: END,
  timeSlotIds: [ids.s3, ids.s4],
  purpose: "Laboratorio settimanale",
  ...extra,
});
const rossi = () => ({ id: ids.rossi, role: "TEACHER" as const });
const bianchi = () => ({ id: ids.bianchi, role: "TEACHER" as const });

async function errorOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  return error as InstanceType<typeof BookingError>;
}

describe("riepilogo e creazione", () => {
  it("segnala i conflitti (anche su una sola fascia), elenca a parte le chiusure e crea solo le date libere", async () => {
    // 26/01: la 4ª è già di Laura Bianchi. 02/02: chiusura.
    await single.createSingleBooking(bianchi(), { roomId: ids.lab, date: "2027-01-26", timeSlotIds: [ids.s4], purpose: "Verifica" }, NOW);
    await prisma.closureDay.create({ data: { startDate: "2027-02-02", endDate: "2027-02-02", reason: "Giornata dello sport" } });

    const preview = await series.previewSeries(rossi(), input(), NOW);
    expect(preview).toMatchObject({ weekday: 2, total: 4, free: ["2027-01-12", "2027-01-19", "2027-02-09"] });
    expect(preview.conflicts).toEqual([{ date: "2027-01-26", description: "4ª ora: prenotata da Laura Bianchi" }]);
    expect(preview.skipped).toEqual([{ date: "2027-02-02", reason: "Giornata dello sport" }]);

    const result = await series.createSeries(rossi(), input(), NOW);
    expect(result).toMatchObject({ created: 3, conflicts: 1, status: "ACTIVE" });
    const rows = await prisma.booking.findMany({ where: { seriesId: result.seriesId } });
    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((r) => r.batchId)).size).toBe(3); // un gruppo per data
    const saved = await prisma.bookingSeries.findUniqueOrThrow({ where: { id: result.seriesId }, include: { timeSlots: true } });
    expect(saved.timeSlots.map((s) => s.id).sort()).toEqual([ids.s3, ids.s4].sort());
    expect(await prisma.auditLog.count({ where: { action: "SERIES_CREATED" } })).toBe(1);
  });

  it("le lezioni bloccano le date come le prenotazioni", async () => {
    await prisma.booking.create({
      data: { kind: "LESSON", roomId: ids.lab, timeSlotId: ids.s3, date: "2027-01-19", ownerId: ids.bianchi, createdById: ids.staff },
    });
    const preview = await series.previewSeries(rossi(), input(), NOW);
    expect(preview.conflicts[0].description).toBe("3ª ora: lezione (Laura Bianchi)");
  });

  it("aula con approvazione: serie e occorrenze nascono in attesa e bloccano gli slot", async () => {
    const result = await series.createSeries(rossi(), input({ roomId: ids.approval }), NOW);
    expect(result.status).toBe("PENDING");
    expect(await prisma.booking.count({ where: { seriesId: result.seriesId, status: "PENDING" } })).toBe(10);
    const again = await series.previewSeries(bianchi(), input({ roomId: ids.approval }), NOW);
    expect(again.free).toEqual([]);
  });

  it("rifiuta serie oltre la fine dell'anno, su aule riservate, o senza date libere", async () => {
    expect((await errorOf(series.previewSeries(rossi(), input({ endDate: "2027-09-07" }), NOW))).code).toBe("VALIDATION");
    expect((await errorOf(series.createSeries(rossi(), input({ roomId: ids.magna }), NOW))).code).toBe("VALIDATION");
    await series.createSeries(rossi(), input(), NOW);
    expect((await errorOf(series.createSeries(bianchi(), input(), NOW))).code).toBe("CONFLICT");
  });
});

describe("annullamento della serie", () => {
  async function createAndRows() {
    const { seriesId } = await series.createSeries(rossi(), input(), NOW);
    const active = async () =>
      (await prisma.booking.findMany({ where: { seriesId, status: "ACTIVE" }, orderBy: { date: "asc" } })).map((r) => r.date);
    return { seriesId, active };
  }

  it("solo questa: le altre occorrenze restano", async () => {
    const { seriesId, active } = await createAndRows();
    await series.cancelSeries(rossi(), { seriesId, mode: "one", pivotDate: "2027-01-26" }, NOW);
    expect(new Set(await active())).toEqual(new Set(["2027-01-12", "2027-01-19", "2027-02-02", "2027-02-09"]));
    expect((await prisma.bookingSeries.findUniqueOrThrow({ where: { id: seriesId } })).endDate).toBe(END);
  });

  it("questa e le successive: la serie si chiude al giorno prima", async () => {
    const { seriesId, active } = await createAndRows();
    await series.cancelSeries(rossi(), { seriesId, mode: "following", pivotDate: "2027-01-26" }, NOW);
    expect(new Set(await active())).toEqual(new Set(["2027-01-12", "2027-01-19"]));
    const saved = await prisma.bookingSeries.findUniqueOrThrow({ where: { id: seriesId } });
    expect(saved).toMatchObject({ endDate: "2027-01-25", status: "ACTIVE" });
  });

  it("tutta la serie: annulla le occorrenze future, le passate restano", async () => {
    const { seriesId, active } = await createAndRows();
    // 20/01/2027: il 12 e il 19 sono passati.
    await series.cancelSeries(rossi(), { seriesId, mode: "all" }, new Date("2027-01-20T08:00:00Z"));
    expect(new Set(await active())).toEqual(new Set(["2027-01-12", "2027-01-19"]));
    expect((await prisma.bookingSeries.findUniqueOrThrow({ where: { id: seriesId } })).status).toBe("CANCELLED");
  });

  it("un docente non può annullare la serie di un altro né una lezione; lo staff sì, con motivo", async () => {
    const { seriesId } = await createAndRows();
    expect((await errorOf(series.cancelSeries(bianchi(), { seriesId, mode: "all" }, NOW))).code).toBe("FORBIDDEN");
    const lesson = await prisma.bookingSeries.create({
      data: { kind: "LESSON", roomId: ids.magna, ownerId: ids.rossi, createdById: ids.staff, weekday: 2, startDate: START, endDate: END },
    });
    expect((await errorOf(series.cancelSeries(rossi(), { seriesId: lesson.id, mode: "all" }, NOW))).code).toBe("FORBIDDEN");
    const staff = { id: ids.staff, role: "STAFF" as const };
    expect((await errorOf(series.cancelSeries(staff, { seriesId, mode: "all" }, NOW))).code).toBe("VALIDATION");
    await expect(series.cancelSeries(staff, { seriesId, mode: "all", reason: "Lavori" }, NOW)).resolves.toEqual({ cancelled: 10 });
  });
});

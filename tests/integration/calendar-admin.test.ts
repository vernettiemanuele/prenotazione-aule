// Modifiche di configurazione con prenotazioni esistenti (SPEC §6.8): chiusure, fasce, fine anno.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";
import { seedBookingFixture, type FixtureIds } from "../support/booking-fixture";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let cal: typeof import("@/lib/server/calendar-admin-service");
let single: typeof import("@/lib/server/booking-service");
let series: typeof import("@/lib/server/series-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let ids: FixtureIds;
let admin: { id: string; role: "ADMIN" };

// Mercoledì 16/12/2026, 08:00 a Roma.
const NOW = new Date("2026-12-16T07:00:00Z");
const TUE = "2027-01-12";
const WED = "2027-01-13";

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  cal = await import("@/lib/server/calendar-admin-service");
  single = await import("@/lib/server/booking-service");
  series = await import("@/lib/server/series-service");
  ({ BookingError } = await import("@/lib/booking/errors"));
  ids = await seedBookingFixture(prisma);
  admin = { id: (await prisma.user.create({ data: { username: "admin", displayName: "Admin", role: "ADMIN" } })).id, role: "ADMIN" };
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
  await prisma.timeSlot.updateMany({ data: { validUntil: null } });
  await prisma.settings.update({ where: { id: 1 }, data: { schoolYearEnd: "2027-08-31", lastLessonDay: "2027-06-09" } });
});

const rossi = () => ({ id: ids.rossi, role: "TEACHER" as const });
const book = (date: string, slot: string, roomId = ids.lab) =>
  single.createSingleBooking(rossi(), { roomId, date, timeSlotIds: [slot], purpose: "Verifica" }, NOW);

async function errorOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  return error as InstanceType<typeof BookingError>;
}

describe("chiusure", () => {
  it("senza prenotazioni coinvolte la chiusura si salva subito", async () => {
    const result = await cal.createClosure(admin, { startDate: TUE, endDate: TUE, reason: "Elezioni" }, { confirm: false }, NOW);
    expect(result).toMatchObject({ kind: "done", cancelled: 0 });
    expect(await prisma.closureDay.count()).toBe(1);
  });

  it("con prenotazioni: anteprima, poi annullamento in blocco con motivo", async () => {
    await book(TUE, ids.s1);
    await book(WED, ids.s2);
    await book("2027-01-14", ids.s1); // fuori dal periodo

    const preview = await cal.createClosure(admin, { startDate: TUE, endDate: WED, reason: "Elezioni" }, { confirm: false }, NOW);
    expect(preview.kind).toBe("preview");
    expect(preview.kind === "preview" && preview.impact.map((r) => r.date)).toEqual([TUE, WED]);
    expect(await prisma.closureDay.count()).toBe(0);

    // Conferma senza motivo: rifiutata, nulla salvato.
    await errorOf(cal.createClosure(admin, { startDate: TUE, endDate: WED, reason: "Elezioni" }, { confirm: true }, NOW));
    expect(await prisma.closureDay.count()).toBe(0);

    const done = await cal.createClosure(
      admin,
      { startDate: TUE, endDate: WED, reason: "Elezioni" },
      { confirm: true, reason: "Chiusura: elezioni" },
      NOW,
    );
    expect(done).toMatchObject({ kind: "done", cancelled: 2 });
    const cancelled = await prisma.booking.findMany({ where: { status: "CANCELLED" } });
    expect(cancelled.map((b) => b.cancellationReason)).toEqual(["Chiusura: elezioni", "Chiusura: elezioni"]);
    expect(await prisma.booking.count({ where: { status: "ACTIVE" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "BOOKING_CANCELLED" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: "CLOSURE_CREATED" } })).toBe(1);
  });

  it("una serie senza più occorrenze attive viene annullata", async () => {
    const created = await series.createSeries(
      rossi(),
      { roomId: ids.lab, date: TUE, endDate: TUE, timeSlotIds: [ids.s3], purpose: "Laboratorio" },
      NOW,
    );
    await cal.createClosure(admin, { startDate: TUE, endDate: TUE, reason: "Ponte" }, { confirm: true, reason: "Ponte" }, NOW);
    expect((await prisma.bookingSeries.findUniqueOrThrow({ where: { id: created.seriesId } })).status).toBe("CANCELLED");
  });

  it("le prenotazioni già iniziate non vengono toccate", async () => {
    // Oggi alle 08:00 la 1ª ora è appena iniziata, la 2ª no.
    await prisma.booking.create({
      data: { roomId: ids.lab, timeSlotId: ids.s1, date: "2026-12-16", ownerId: ids.rossi, createdById: ids.rossi },
    });
    await prisma.booking.create({
      data: { roomId: ids.lab, timeSlotId: ids.s2, date: "2026-12-16", ownerId: ids.rossi, createdById: ids.rossi },
    });
    const preview = await cal.createClosure(admin, { startDate: "2026-12-16", endDate: "2026-12-16", reason: "Neve" }, { confirm: false }, NOW);
    expect(preview.kind === "preview" && preview.impact.map((r) => r.slotLabel)).toEqual(["2ª ora"]);
  });

  it("solo l'admin modifica il calendario", async () => {
    const staff = { id: ids.staff, role: "STAFF" as const };
    expect((await errorOf(cal.createClosure(staff, { startDate: TUE, endDate: TUE, reason: "X" }, { confirm: true }, NOW))).code).toBe("FORBIDDEN");
  });
});

describe("fasce orarie", () => {
  it("non si cambiano orari di una fascia con prenotazioni future; il nome sì", async () => {
    await book(TUE, ids.s2);
    const err = await errorOf(cal.updateTimeSlot(admin, ids.s2, { label: "2ª ora", startTime: "09:00", endTime: "09:50", daysOfWeek: [1, 2, 3, 4, 5] }, NOW));
    expect(err.messages[0]).toMatch(/prenotazioni o lezioni future/);
    await cal.updateTimeSlot(admin, ids.s2, { label: "Seconda ora", startTime: "08:55", endTime: "09:50", daysOfWeek: [1, 2, 3, 4, 5] }, NOW);
    expect((await prisma.timeSlot.findUniqueOrThrow({ where: { id: ids.s2 } })).label).toBe("Seconda ora");
    await prisma.timeSlot.update({ where: { id: ids.s2 }, data: { label: "2ª ora" } });
  });

  it("disattivazione da una data: anteprima e annullamento delle occorrenze successive", async () => {
    await book(TUE, ids.s4);
    await book("2027-01-19", ids.s4);
    const preview = await cal.deactivateTimeSlot(admin, ids.s4, "2027-01-15", { confirm: false }, NOW);
    expect(preview.kind === "preview" && preview.impact.map((r) => r.date)).toEqual(["2027-01-19"]);
    await cal.deactivateTimeSlot(admin, ids.s4, "2027-01-15", { confirm: true, reason: "Nuovo orario" }, NOW);
    expect((await prisma.timeSlot.findUniqueOrThrow({ where: { id: ids.s4 } })).validUntil).toBe("2027-01-14");
    expect(await prisma.booking.count({ where: { status: "ACTIVE" } })).toBe(1);
    // Dopo la data la fascia non è più prenotabile.
    expect((await errorOf(book("2027-01-26", ids.s4))).code).toBe("VALIDATION");
  });

  it("una fascia nuova non può sovrapporsi a una esistente; una mai usata si elimina", async () => {
    await errorOf(cal.createTimeSlot(admin, { label: "Extra", startTime: "11:30", endTime: "12:30", daysOfWeek: [1], validFrom: null }));
    const slot = await cal.createTimeSlot(admin, { label: "5ª ora", startTime: "11:50", endTime: "12:45", daysOfWeek: [1, 2, 3, 4, 5], validFrom: null });
    expect(slot.order).toBe(5);
    await cal.deleteTimeSlot(admin, slot.id);
    expect(await prisma.timeSlot.findUnique({ where: { id: slot.id } })).toBeNull();
    // Una fascia usata (anche solo da una prenotazione annullata) non si elimina.
    await book(TUE, ids.s1);
    expect((await errorOf(cal.deleteTimeSlot(admin, ids.s1))).code).toBe("VALIDATION");
  });
});

describe("impostazioni dell'anno", () => {
  it("anticipare la fine dell'anno annulla le prenotazioni oltre la nuova data, con anteprima", async () => {
    await book(TUE, ids.s1);
    const input = { schoolYearStart: "2026-09-14", lastLessonDay: "2027-01-08", schoolYearEnd: "2027-01-10", singleBookingWindowDays: 60 };
    const preview = await cal.updateSettings(admin, input, { confirm: false }, NOW);
    expect(preview.kind === "preview" && preview.impact).toHaveLength(1);
    await cal.updateSettings(admin, input, { confirm: true, reason: "Fine anno anticipata" }, NOW);
    expect(await prisma.booking.count({ where: { status: "ACTIVE" } })).toBe(0);
  });

  it("date fuori ordine rifiutate", async () => {
    const input = { schoolYearStart: "2026-09-14", lastLessonDay: "2027-09-09", schoolYearEnd: "2027-08-31", singleBookingWindowDays: 60 };
    expect((await errorOf(cal.updateSettings(admin, input, { confirm: true }, NOW))).code).toBe("VALIDATION");
  });
});

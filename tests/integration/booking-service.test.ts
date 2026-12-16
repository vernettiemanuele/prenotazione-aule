// Servizio prenotazioni sul DB reale: creazione multi-fascia, conflitti (anche concorrenti),
// approvazione, permessi di annullamento e AuditLog.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let service: typeof import("@/lib/server/booking-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;

// Mercoledì 16/12/2026, 08:00 a Roma. Si prenota per giovedì 17.
const NOW = new Date("2026-12-16T07:00:00Z");
const DATE = "2026-12-17";

const ids = {} as Record<"lab" | "approval" | "magna" | "rossi" | "bianchi" | "staff" | "s1" | "s2" | "s3" | "s4", string>;
const teacher = (id: string) => ({ id, role: "TEACHER" as const });

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  service = await import("@/lib/server/booking-service");
  ({ BookingError } = await import("@/lib/booking/errors"));

  await prisma.settings.create({
    data: { id: 1, schoolYearStart: "2026-09-14", lastLessonDay: "2027-06-09", schoolYearEnd: "2027-08-31" },
  });
  const times = [
    ["08:00", "08:55"],
    ["08:55", "09:50"],
    ["09:50", "10:45"],
    ["10:55", "11:50"],
  ];
  for (const [i, [startTime, endTime]] of times.entries()) {
    const slot = await prisma.timeSlot.create({
      data: { label: `${i + 1}ª ora`, order: i + 1, startTime, endTime, daysOfWeek: [1, 2, 3, 4, 5] },
    });
    ids[`s${i + 1}` as "s1"] = slot.id;
  }
  const building = await prisma.building.create({ data: { name: "Principale", code: "P" } });
  const floor = await prisma.floor.create({ data: { buildingId: building.id, level: 0, label: "Piano terra" } });
  ids.lab = (await prisma.room.create({ data: { name: "Lab 1", code: "L1", type: "LAB", floorId: floor.id } })).id;
  ids.approval = (
    await prisma.room.create({ data: { name: "Lab chimica", code: "LC", type: "LAB", floorId: floor.id, requiresApproval: true } })
  ).id;
  ids.magna = (
    await prisma.room.create({ data: { name: "Aula magna", code: "AM", floorId: floor.id, bookingPolicy: "STAFF_ONLY" } })
  ).id;
  const user = (username: string, displayName: string, role: "TEACHER" | "STAFF" = "TEACHER") =>
    prisma.user.create({ data: { username, displayName, role } });
  ids.rossi = (await user("m.rossi", "Mario Rossi")).id;
  ids.bianchi = (await user("l.bianchi", "Laura Bianchi")).id;
  ids.staff = (await user("staff", "Segreteria", "STAFF")).id;
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.booking.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.closureDay.deleteMany();
});

const book = (actorId: string, roomId: string, slots: string[], extra: object = {}, role: "TEACHER" | "STAFF" = "TEACHER") =>
  service.createSingleBooking(
    { id: actorId, role },
    { roomId, date: DATE, timeSlotIds: slots, purpose: "Esercitazione", ...extra },
    NOW,
  );

async function expectBookingError(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  expect((error as InstanceType<typeof BookingError>).code).toBe(code);
  return error as InstanceType<typeof BookingError>;
}

describe("createSingleBooking", () => {
  it("crea una riga per fascia con lo stesso batchId e registra l'AuditLog", async () => {
    const { batchId, status } = await book(ids.rossi, ids.lab, [ids.s3, ids.s4]);
    expect(status).toBe("ACTIVE");
    const rows = await prisma.booking.findMany({ where: { batchId } });
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.ownerId === ids.rossi && r.date === DATE && r.kind === "BOOKING")).toBe(true);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "BOOKING_CREATED" } });
    expect(log).toMatchObject({ userId: ids.rossi, entityId: batchId });
  });

  it("rifiuta un'ora già occupata, dice da chi e non crea nessuna delle ore richieste", async () => {
    await book(ids.rossi, ids.lab, [ids.s2]);
    const error = await expectBookingError(book(ids.bianchi, ids.lab, [ids.s1, ids.s2]), "CONFLICT");
    expect(error.messages[0]).toContain("Mario Rossi");
    expect(await prisma.booking.count({ where: { ownerId: ids.bianchi } })).toBe(0);
  });

  it("con richieste contemporanee sulla stessa ora ne riesce una sola", async () => {
    const results = await Promise.allSettled([
      book(ids.rossi, ids.lab, [ids.s1]),
      book(ids.bianchi, ids.lab, [ids.s1]),
      book(ids.staff, ids.lab, [ids.s1], {}, "STAFF"),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of results.filter((r) => r.status === "rejected")) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(BookingError);
    }
    expect(await prisma.booking.count({ where: { timeSlotId: ids.s1 } })).toBe(1);
  });

  it("un'ora annullata torna prenotabile", async () => {
    const { batchId } = await book(ids.rossi, ids.lab, [ids.s1]);
    await service.cancelBookingGroup(teacher(ids.rossi), batchId, null, NOW);
    await expect(book(ids.bianchi, ids.lab, [ids.s1])).resolves.toMatchObject({ status: "ACTIVE" });
  });

  it("aula con approvazione: in attesa per il docente, attiva per lo staff; l'attesa blocca lo slot", async () => {
    expect((await book(ids.rossi, ids.approval, [ids.s1])).status).toBe("PENDING");
    await expectBookingError(book(ids.bianchi, ids.approval, [ids.s1]), "CONFLICT");
    expect((await book(ids.staff, ids.approval, [ids.s2], {}, "STAFF")).status).toBe("ACTIVE");
  });

  it("applica le regole: aula riservata, ore non consecutive, chiusura", async () => {
    await expectBookingError(book(ids.rossi, ids.magna, [ids.s1]), "VALIDATION");
    await expect(book(ids.staff, ids.magna, [ids.s1], {}, "STAFF")).resolves.toBeTruthy();
    await expectBookingError(book(ids.rossi, ids.lab, [ids.s1, ids.s3]), "VALIDATION");
    await prisma.closureDay.create({ data: { startDate: DATE, endDate: DATE, reason: "Sciopero" } });
    const error = await expectBookingError(book(ids.rossi, ids.lab, [ids.s4]), "VALIDATION");
    expect(error.messages.join(" ")).toContain("Sciopero");
  });

  it("solo staff e admin prenotano per conto di altri", async () => {
    await expectBookingError(book(ids.rossi, ids.lab, [ids.s1], { ownerId: ids.bianchi }), "FORBIDDEN");
    await book(ids.staff, ids.lab, [ids.s1], { ownerId: ids.bianchi }, "STAFF");
    const row = await prisma.booking.findFirstOrThrow();
    expect(row).toMatchObject({ ownerId: ids.bianchi, createdById: ids.staff });
  });
});

describe("cancelBookingGroup", () => {
  it("un docente non può annullare la prenotazione di un altro", async () => {
    const { batchId } = await book(ids.rossi, ids.lab, [ids.s1]);
    await expectBookingError(service.cancelBookingGroup(teacher(ids.bianchi), batchId, null, NOW), "FORBIDDEN");
    expect(await prisma.booking.count({ where: { status: "ACTIVE" } })).toBe(1);
  });

  it("lo staff può annullare quella di un docente solo indicando il motivo", async () => {
    const { batchId } = await book(ids.rossi, ids.lab, [ids.s1, ids.s2]);
    const staff = { id: ids.staff, role: "STAFF" as const };
    await expectBookingError(service.cancelBookingGroup(staff, batchId, "  ", NOW), "VALIDATION");
    await service.cancelBookingGroup(staff, batchId, "Aula inagibile", NOW);
    const rows = await prisma.booking.findMany({ where: { batchId } });
    expect(rows.every((r) => r.status === "CANCELLED" && r.cancellationReason === "Aula inagibile")).toBe(true);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "BOOKING_CANCELLED" } });
    expect(log.userId).toBe(ids.staff);
  });

  it("annulla solo le ore non ancora iniziate", async () => {
    const { batchId } = await book(ids.rossi, ids.lab, [ids.s3, ids.s4]);
    // Giovedì alle 10:00: la 3ª (09:50) è iniziata, la 4ª (10:55) no.
    const during = new Date("2026-12-17T09:00:00Z");
    const result = await service.cancelBookingGroup(teacher(ids.rossi), batchId, null, during);
    expect(result).toEqual({ cancelled: 1, skipped: 1 });
    const after = new Date("2026-12-17T10:00:00Z");
    await expectBookingError(service.cancelBookingGroup(teacher(ids.rossi), batchId, null, after), "NOT_CANCELLABLE");
  });
});

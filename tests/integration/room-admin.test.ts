// Aule dall'area admin: modifiche che tolgono prenotabilità (anteprima + annullamento, SPEC §6.8).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";
import { seedBookingFixture, type FixtureIds } from "../support/booking-fixture";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let rooms: typeof import("@/lib/server/room-admin-service");
let single: typeof import("@/lib/server/booking-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let ids: FixtureIds;
let admin: { id: string; role: "ADMIN" };

const NOW = new Date("2026-12-16T07:00:00Z");
const TUE = "2027-01-12";

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  rooms = await import("@/lib/server/room-admin-service");
  single = await import("@/lib/server/booking-service");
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
  await prisma.room.update({ where: { id: ids.lab }, data: { active: true, bookable: true, bookingPolicy: "ALL" } });
});

async function labInput(overrides: Partial<import("@/lib/server/room-admin-service").RoomInput> = {}) {
  const lab = await prisma.room.findUniqueOrThrow({ where: { id: ids.lab } });
  return {
    name: lab.name,
    code: lab.code,
    type: lab.type,
    floorId: lab.floorId,
    disciplineId: lab.disciplineId,
    capacity: lab.capacity,
    equipment: [],
    bookable: lab.bookable,
    active: lab.active,
    bookingPolicy: lab.bookingPolicy,
    requiresApproval: lab.requiresApproval,
    notes: null,
    ...overrides,
  };
}

async function seedOccupancy() {
  await single.createSingleBooking({ id: ids.rossi, role: "TEACHER" }, { roomId: ids.lab, date: TUE, timeSlotIds: [ids.s1] }, NOW);
  await single.createSingleBooking({ id: ids.staff, role: "STAFF" }, { roomId: ids.lab, date: TUE, timeSlotIds: [ids.s2] }, NOW);
  await prisma.booking.create({
    data: { kind: "LESSON", roomId: ids.lab, timeSlotId: ids.s3, date: TUE, ownerId: ids.bianchi, createdById: ids.staff },
  });
}

const activeSlots = async () =>
  (await prisma.booking.findMany({ where: { status: "ACTIVE" }, include: { timeSlot: true } })).map((b) => b.timeSlot.label).sort();

describe("modifiche di un'aula", () => {
  it("riservata allo staff: annullate solo le prenotazioni fatte dai docenti", async () => {
    await seedOccupancy();
    const input = await labInput({ bookingPolicy: "STAFF_ONLY" });
    const preview = await rooms.updateRoom(admin, ids.lab, input, { confirm: false }, NOW);
    expect(preview?.kind === "preview" && preview.impact).toHaveLength(1);
    await rooms.updateRoom(admin, ids.lab, input, { confirm: true, reason: "Riservata" }, NOW);
    expect(await activeSlots()).toEqual(["2ª ora", "3ª ora"]);
  });

  it("non prenotabile: annullate le prenotazioni, le lezioni restano", async () => {
    await seedOccupancy();
    await rooms.updateRoom(admin, ids.lab, await labInput({ bookable: false }), { confirm: true, reason: "Lavori" }, NOW);
    expect(await activeSlots()).toEqual(["3ª ora"]);
  });

  it("disattivata: annullato tutto, lezioni comprese", async () => {
    await seedOccupancy();
    const preview = await rooms.updateRoom(admin, ids.lab, await labInput({ active: false }), { confirm: false }, NOW);
    expect(preview?.kind === "preview" && preview.impact).toHaveLength(3);
    await rooms.updateRoom(admin, ids.lab, await labInput({ active: false }), { confirm: true, reason: "Aula chiusa" }, NOW);
    expect(await activeSlots()).toEqual([]);
  });

  it("cambi che non tolgono prenotabilità si salvano subito", async () => {
    await seedOccupancy();
    const result = await rooms.updateRoom(admin, ids.lab, await labInput({ name: "Lab 1 rinnovato", capacity: 28 }), { confirm: false }, NOW);
    expect(result).toMatchObject({ kind: "done", cancelled: 0 });
  });

  it("cambiando piano la posizione sulla mappa si azzera", async () => {
    await prisma.room.update({ where: { id: ids.lab }, data: { mapX: 1, mapY: 1, mapWidth: 2, mapHeight: 2 } });
    const lab = await prisma.room.findUniqueOrThrow({ where: { id: ids.lab }, include: { floor: true } });
    const other = await prisma.floor.create({ data: { buildingId: lab.floor.buildingId, level: 1, label: "Primo piano" } });
    await rooms.updateRoom(admin, ids.lab, await labInput({ floorId: other.id }), { confirm: false }, NOW);
    expect((await prisma.room.findUniqueOrThrow({ where: { id: ids.lab } })).mapX).toBeNull();
    await prisma.room.update({ where: { id: ids.lab }, data: { floorId: lab.floorId } });
    await prisma.floor.delete({ where: { id: other.id } });
  });

  it("codice unico e normalizzato", async () => {
    const created = await rooms.createRoom(admin, { ...(await labInput()), code: " 99x1 ", name: "Nuova" });
    expect(created?.code).toBe("99X1");
    const err = await rooms.createRoom(admin, { ...(await labInput()), code: "99X1", name: "Doppia" }).catch((e) => e);
    expect(err).toBeInstanceOf(BookingError);
  });

  it("disciplina in uso non eliminabile", async () => {
    const d = await rooms.saveDiscipline(admin, { name: "Chimica", color: "#AA3300" });
    await prisma.room.update({ where: { id: ids.lab }, data: { disciplineId: d.id } });
    expect(await rooms.deleteStructure(admin, "discipline", d.id).catch((e) => e)).toBeInstanceOf(BookingError);
    await prisma.room.update({ where: { id: ids.lab }, data: { disciplineId: null } });
    await rooms.deleteStructure(admin, "discipline", d.id);
  });
});

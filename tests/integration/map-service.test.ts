// Editor della mappa sul DB: posizionamento, sovrapposizioni, griglia del piano, permessi.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase } from "../support/test-db";
import { seedBookingFixture, type FixtureIds } from "../support/booking-fixture";

let db: ReturnType<typeof createTestDatabase>;
let prisma: typeof import("@/lib/db").prisma;
let map: typeof import("@/lib/server/map-service");
let BookingError: typeof import("@/lib/booking/errors").BookingError;
let ids: FixtureIds;
let adminId: string;

beforeAll(async () => {
  db = createTestDatabase();
  process.env.DATABASE_URL = db.url;
  ({ prisma } = await import("@/lib/db"));
  map = await import("@/lib/server/map-service");
  ({ BookingError } = await import("@/lib/booking/errors"));
  ids = await seedBookingFixture(prisma);
  adminId = (await prisma.user.create({ data: { username: "admin", displayName: "Admin", role: "ADMIN" } })).id;
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.room.updateMany({ data: { mapX: null, mapY: null, mapWidth: null, mapHeight: null } });
  await prisma.floor.updateMany({ data: { gridWidth: 20, gridHeight: 10 } });
  await prisma.auditLog.deleteMany();
});

const admin = () => ({ id: adminId, role: "ADMIN" as const });

async function errorOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(BookingError);
  return error as InstanceType<typeof BookingError>;
}

describe("posizionamento delle aule", () => {
  it("salva la posizione, la toglie e registra nel registro attività", async () => {
    await map.setRoomPosition(admin(), ids.lab, { x: 2, y: 1, width: 4, height: 3 });
    expect(await prisma.room.findUniqueOrThrow({ where: { id: ids.lab } })).toMatchObject({
      mapX: 2,
      mapY: 1,
      mapWidth: 4,
      mapHeight: 3,
    });
    await map.setRoomPosition(admin(), ids.lab, null);
    expect((await prisma.room.findUniqueOrThrow({ where: { id: ids.lab } })).mapX).toBeNull();
    expect(await prisma.auditLog.count({ where: { action: "ROOM_UPDATED" } })).toBe(2);
  });

  it("rifiuta posizioni fuori griglia o sovrapposte; toccarsi è ammesso", async () => {
    await map.setRoomPosition(admin(), ids.lab, { x: 0, y: 0, width: 4, height: 3 });
    const outside = await errorOf(map.setRoomPosition(admin(), ids.approval, { x: 18, y: 0, width: 4, height: 2 }));
    expect(outside.messages).toEqual(["L'aula esce dalla griglia a destra (larghezza del piano: 20)."]);
    const overlap = await errorOf(map.setRoomPosition(admin(), ids.approval, { x: 3, y: 2, width: 2, height: 2 }));
    expect(overlap.messages).toEqual(["Si sovrappone a: L1."]);
    await map.setRoomPosition(admin(), ids.approval, { x: 4, y: 0, width: 2, height: 2 });
    // Spostare un'aula su sé stessa non è una sovrapposizione.
    await map.setRoomPosition(admin(), ids.lab, { x: 0, y: 1, width: 4, height: 3 });
  });

  it("la griglia del piano deve contenere le aule posizionate", async () => {
    await map.setRoomPosition(admin(), ids.lab, { x: 10, y: 5, width: 4, height: 3 });
    const floorId = (await prisma.room.findUniqueOrThrow({ where: { id: ids.lab } })).floorId;
    const error = await errorOf(map.setFloorGrid(admin(), floorId, { width: 12, height: 10 }));
    expect(error.messages).toEqual(["La griglia deve contenere le aule già posizionate: almeno 14 × 8."]);
    await map.setFloorGrid(admin(), floorId, { width: 14, height: 8 });
    expect(await prisma.floor.findUniqueOrThrow({ where: { id: floorId } })).toMatchObject({ gridWidth: 14, gridHeight: 8 });
  });

  it("solo l'amministratore modifica la mappa", async () => {
    const staff = { id: ids.staff, role: "STAFF" as const };
    expect((await errorOf(map.setRoomPosition(staff, ids.lab, { x: 0, y: 0, width: 1, height: 1 }))).code).toBe("FORBIDDEN");
  });
});

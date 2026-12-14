// Il vincolo anti doppia prenotazione è nel database (SPEC §5): qui si verifica l'indice
// univoco parziale su (roomId, date, timeSlotId) per le righe ACTIVE e PENDING.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaClient } from "@/lib/prisma-client";
import { createTestDatabase } from "../support/test-db";

let db: ReturnType<typeof createTestDatabase>;
let prisma: ReturnType<typeof createPrismaClient>;
let ids: { roomId: string; timeSlotId: string; ownerId: string };

beforeAll(async () => {
  db = createTestDatabase();
  prisma = createPrismaClient(db.url);

  const user = await prisma.user.create({ data: { username: "docente", displayName: "Docente" } });
  const building = await prisma.building.create({ data: { name: "Edificio", code: "E" } });
  const floor = await prisma.floor.create({ data: { buildingId: building.id, level: 0, label: "Piano terra" } });
  const room = await prisma.room.create({ data: { name: "Lab", code: "LAB1", floorId: floor.id, type: "LAB" } });
  const slot = await prisma.timeSlot.create({ data: { label: "1ª ora", order: 1, startTime: "08:00", endTime: "08:55" } });
  ids = { roomId: room.id, timeSlotId: slot.id, ownerId: user.id };
});

afterAll(async () => {
  await prisma?.$disconnect();
  db?.cleanup();
});

beforeEach(async () => {
  await prisma.booking.deleteMany();
});

function booking(status: "ACTIVE" | "PENDING" | "CANCELLED" | "REJECTED", date = "2027-03-02") {
  return prisma.booking.create({
    data: { ...ids, createdById: ids.ownerId, date, status },
  });
}

describe("indice univoco parziale sulle prenotazioni", () => {
  it("rifiuta una seconda prenotazione attiva sullo stesso slot", async () => {
    await booking("ACTIVE");
    await expect(booking("ACTIVE")).rejects.toThrow();
  });

  it("una richiesta in attesa occupa lo slot", async () => {
    await booking("PENDING");
    await expect(booking("ACTIVE")).rejects.toThrow();
    await expect(booking("PENDING")).rejects.toThrow();
  });

  it("le prenotazioni annullate o rifiutate non occupano lo slot", async () => {
    await booking("CANCELLED");
    await booking("REJECTED");
    await expect(booking("ACTIVE")).resolves.toBeDefined();
    await expect(booking("CANCELLED")).resolves.toBeDefined();
  });

  it("date diverse non sono in conflitto", async () => {
    await booking("ACTIVE", "2027-03-02");
    await expect(booking("ACTIVE", "2027-03-09")).resolves.toBeDefined();
  });

  it("con richieste contemporanee ne riesce una sola", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => booking("ACTIVE")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.booking.count({ where: { status: "ACTIVE" } })).toBe(1);
  });
});

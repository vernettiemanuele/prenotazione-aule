// Posizionamento delle aule sulla mappa (SPEC §6.1, editor dell'admin).
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { BookingError } from "@/lib/booking/errors";
import { minimumGrid, overlappingRooms, placementErrors, roomRect, type MapRect } from "@/lib/map";
import type { Actor } from "./booking-service";

function requireAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new BookingError("FORBIDDEN", ["Solo l'amministratore modifica la mappa."]);
}

async function placedRoomsOn(floorId: string) {
  const rooms = await prisma.room.findMany({
    where: { floorId },
    select: { id: true, code: true, mapX: true, mapY: true, mapWidth: true, mapHeight: true },
  });
  return rooms.flatMap((r) => {
    const rect = roomRect(r);
    return rect ? [{ id: r.id, code: r.code, rect }] : [];
  });
}

/** Posiziona un'aula sul suo piano, oppure la toglie dalla mappa (`rect` null). */
export async function setRoomPosition(actor: Actor, roomId: string, rect: MapRect | null) {
  requireAdmin(actor);
  const room = await prisma.room.findUnique({ where: { id: roomId }, include: { floor: true } });
  if (!room) throw new BookingError("NOT_FOUND", ["Aula non trovata."]);

  if (rect) {
    const errors = placementErrors(rect, { width: room.floor.gridWidth, height: room.floor.gridHeight });
    if (errors.length > 0) throw new BookingError("VALIDATION", errors);
    const overlaps = overlappingRooms(rect, await placedRoomsOn(room.floorId), room.id);
    if (overlaps.length > 0) {
      throw new BookingError("VALIDATION", [`Si sovrappone a: ${overlaps.map((o) => o.code).join(", ")}.`]);
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.room.update({
      where: { id: room.id },
      data: { mapX: rect?.x ?? null, mapY: rect?.y ?? null, mapWidth: rect?.width ?? null, mapHeight: rect?.height ?? null },
    });
    await writeAuditLog(
      {
        userId: actor.id,
        action: "ROOM_UPDATED",
        entityType: "Room",
        entityId: room.id,
        details: { roomCode: room.code, map: rect ?? null, before: roomRect(room) },
      },
      tx,
    );
  });
}

/** Dimensioni della griglia di un piano: deve contenere tutte le aule già posizionate. */
export async function setFloorGrid(actor: Actor, floorId: string, grid: { width: number; height: number }) {
  requireAdmin(actor);
  const floor = await prisma.floor.findUnique({ where: { id: floorId } });
  if (!floor) throw new BookingError("NOT_FOUND", ["Piano non trovato."]);
  if (![grid.width, grid.height].every((v) => Number.isInteger(v) && v >= 1 && v <= 200)) {
    throw new BookingError("VALIDATION", ["Larghezza e altezza della griglia vanno da 1 a 200."]);
  }
  const needed = minimumGrid(await placedRoomsOn(floorId));
  if (grid.width < needed.width || grid.height < needed.height) {
    throw new BookingError("VALIDATION", [
      `La griglia deve contenere le aule già posizionate: almeno ${needed.width} × ${needed.height}.`,
    ]);
  }
  await prisma.$transaction(async (tx) => {
    await tx.floor.update({ where: { id: floorId }, data: { gridWidth: grid.width, gridHeight: grid.height } });
    await writeAuditLog(
      {
        userId: actor.id,
        action: "ROOM_UPDATED",
        entityType: "Floor",
        entityId: floorId,
        details: { grid, before: { width: floor.gridWidth, height: floor.gridHeight } },
      },
      tx,
    );
  });
}

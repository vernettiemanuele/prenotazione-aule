// Aule, edifici, piani e discipline dall'area admin (SPEC §6.7). Le modifiche a un'aula che
// tolgono prenotabilità passano da runConfigChange (anteprima + annullamento in blocco, §6.8).
import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { BookingError, isUniqueConstraintError } from "@/lib/booking/errors";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { BookingPolicy, RoomType } from "@/lib/generated/prisma/enums";
import type { Actor } from "./booking-service";
import { runConfigChange } from "./config-change";

export type RoomInput = {
  name: string;
  code: string;
  type: RoomType;
  floorId: string;
  disciplineId: string | null;
  capacity: number | null;
  equipment: string[];
  bookable: boolean;
  active: boolean;
  bookingPolicy: BookingPolicy;
  requiresApproval: boolean;
  notes: string | null;
};

type Confirm = { confirm: boolean; reason?: string | null };

function requireAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new BookingError("FORBIDDEN", ["Operazione riservata all'amministratore."]);
}

function invalid(...messages: string[]): never {
  throw new BookingError("VALIDATION", messages);
}

function normalizeRoom(input: RoomInput): RoomInput {
  const room = {
    ...input,
    name: input.name.trim(),
    code: input.code.trim().toUpperCase(),
    notes: input.notes?.trim() || null,
    equipment: [...new Set(input.equipment.map((e) => e.trim()).filter(Boolean))].slice(0, 20),
  };
  const errors: string[] = [];
  if (!room.name) errors.push("Indica il nome dell'aula.");
  if (!/^[A-Z0-9][A-Z0-9._-]{0,19}$/.test(room.code))
    errors.push("Codice non valido (es. 79L1: lettere, numeri, punto o trattino).");
  if (room.capacity !== null && (!Number.isInteger(room.capacity) || room.capacity < 1 || room.capacity > 1000)) {
    errors.push("Posti: un numero da 1 a 1000 (vuoto se non rilevante).");
  }
  if (errors.length) invalid(...errors);
  return room;
}

async function checkRefs(input: RoomInput) {
  const [floor, discipline] = await Promise.all([
    prisma.floor.findUnique({ where: { id: input.floorId } }),
    input.disciplineId ? prisma.discipline.findUnique({ where: { id: input.disciplineId } }) : null,
  ]);
  if (!floor) invalid("Piano non valido.");
  if (input.disciplineId && !discipline) invalid("Disciplina non valida.");
}

const duplicate = (error: unknown): never => {
  if (isUniqueConstraintError(error)) invalid("Esiste già un'aula con questo codice.");
  throw error;
};

export async function createRoom(actor: Actor, input: RoomInput) {
  requireAdmin(actor);
  const room = normalizeRoom(input);
  await checkRefs(room);
  try {
    return await prisma.$transaction(async (tx) => {
      const created = await tx.room.create({ data: room });
      await writeAuditLog(
        {
          userId: actor.id,
          action: "ROOM_CREATED",
          entityType: "Room",
          entityId: created.id,
          details: { code: room.code, name: room.name },
        },
        tx,
      );
      return created;
    });
  } catch (error) {
    duplicate(error);
  }
}

/**
 * Prenotazioni future che una modifica dell'aula renderebbe non più valide:
 * aula disattivata → tutte (lezioni comprese); resa non prenotabile → le prenotazioni dei docenti
 * e dello staff; riservata allo staff → quelle fatte da docenti.
 */
export function roomImpactWhere(
  roomId: string,
  before: { active: boolean; bookable: boolean; bookingPolicy: BookingPolicy },
  after: { active: boolean; bookable: boolean; bookingPolicy: BookingPolicy },
): Prisma.BookingWhereInput | null {
  if (before.active && !after.active) return { roomId };
  if (before.bookable && !after.bookable) return { roomId, kind: "BOOKING" };
  if (before.bookingPolicy === "ALL" && after.bookingPolicy === "STAFF_ONLY") {
    return { roomId, kind: "BOOKING", createdBy: { role: "TEACHER" } };
  }
  return null;
}

export async function updateRoom(actor: Actor, id: string, input: RoomInput, opts: Confirm, now = new Date()) {
  requireAdmin(actor);
  const room = normalizeRoom(input);
  await checkRefs(room);
  const current = await prisma.room.findUnique({ where: { id } });
  if (!current) throw new BookingError("NOT_FOUND", ["Aula non trovata."]);
  // Cambiando piano la posizione sulla mappa non ha più senso: l'aula va riposizionata.
  const position = current.floorId !== room.floorId ? { mapX: null, mapY: null, mapWidth: null, mapHeight: null } : {};
  try {
    return await runConfigChange(
      actor,
      {
        ...opts,
        impactWhere: roomImpactWhere(id, current, room),
        apply: (tx) => tx.room.update({ where: { id }, data: { ...room, ...position } }),
        audit: () => ({
          action: "ROOM_UPDATED",
          entityType: "Room",
          entityId: id,
          details: {
            code: room.code,
            changed: Object.keys(room).filter(
              (k) => JSON.stringify(current[k as keyof typeof current]) !== JSON.stringify(room[k as keyof RoomInput]),
            ),
          },
        }),
      },
      now,
    );
  } catch (error) {
    duplicate(error);
  }
}

// --- Edifici, piani, discipline ---------------------------------------------

async function audited(
  actor: Actor,
  action: "BUILDING_UPDATED" | "DISCIPLINE_UPDATED",
  entity: string,
  run: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<{ id: string }>,
  details: Prisma.InputJsonObject,
) {
  requireAdmin(actor);
  try {
    return await prisma.$transaction(async (tx) => {
      const row = await run(tx);
      await writeAuditLog({ userId: actor.id, action, entityType: entity, entityId: row.id, details }, tx);
      return row;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) invalid("Nome o codice già usato.");
    throw error;
  }
}

export function saveBuilding(actor: Actor, input: { id?: string; name: string; code: string; order: number }) {
  const data = { name: input.name.trim(), code: input.code.trim().toUpperCase(), order: input.order };
  if (!data.name || !data.code) invalid("Indica nome e codice dell'edificio.");
  return audited(
    actor,
    "BUILDING_UPDATED",
    "Building",
    (tx) => (input.id ? tx.building.update({ where: { id: input.id }, data }) : tx.building.create({ data })),
    data,
  );
}

export function saveFloor(actor: Actor, input: { id?: string; buildingId: string; level: number; label: string }) {
  const data = { buildingId: input.buildingId, level: input.level, label: input.label.trim(), order: input.level };
  if (!data.label) invalid("Indica il nome del piano (es. Primo piano).");
  if (!Number.isInteger(data.level) || data.level < -5 || data.level > 20)
    invalid("Livello non valido (0 = piano terra, -1 = seminterrato).");
  return audited(
    actor,
    "BUILDING_UPDATED",
    "Floor",
    (tx) => (input.id ? tx.floor.update({ where: { id: input.id }, data }) : tx.floor.create({ data })),
    data,
  );
}

const COLOR_RE = /^#[0-9a-f]{6}$/i;

export function saveDiscipline(actor: Actor, input: { id?: string; name: string; color: string }) {
  const data = { name: input.name.trim(), color: input.color.toLowerCase() };
  if (!data.name) invalid("Indica il nome della disciplina.");
  if (!COLOR_RE.test(data.color)) invalid("Colore non valido.");
  return audited(
    actor,
    "DISCIPLINE_UPDATED",
    "Discipline",
    (tx) => (input.id ? tx.discipline.update({ where: { id: input.id }, data }) : tx.discipline.create({ data })),
    data,
  );
}

/** Elimina solo ciò che non è usato: un edificio senza piani, un piano senza aule, una disciplina senza aule. */
export async function deleteStructure(actor: Actor, kind: "building" | "floor" | "discipline", id: string) {
  requireAdmin(actor);
  const used =
    kind === "building"
      ? await prisma.floor.count({ where: { buildingId: id } })
      : kind === "floor"
        ? await prisma.room.count({ where: { floorId: id } })
        : await prisma.room.count({ where: { disciplineId: id } });
  if (used > 0) {
    invalid(
      kind === "building"
        ? "L'edificio ha dei piani: eliminali prima."
        : kind === "floor"
          ? "Il piano ha delle aule: spostale prima."
          : "La disciplina è assegnata ad alcune aule.",
    );
  }
  await prisma.$transaction(async (tx) => {
    if (kind === "building") await tx.building.delete({ where: { id } });
    else if (kind === "floor") await tx.floor.delete({ where: { id } });
    else await tx.discipline.delete({ where: { id } });
    await writeAuditLog(
      {
        userId: actor.id,
        action: kind === "discipline" ? "DISCIPLINE_UPDATED" : "BUILDING_UPDATED",
        entityType: kind,
        entityId: id,
        details: { deleted: true },
      },
      tx,
    );
  });
}

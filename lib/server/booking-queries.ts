// Letture per le pagine di disponibilità e prenotazioni.
import "server-only";
import { prisma } from "@/lib/db";
import type { Role, RoomType } from "@/lib/generated/prisma/enums";
import { canActorBook, roomState, type RoomState } from "@/lib/booking/status";
import { groupBookings } from "@/lib/booking/grouping";
import { canCancelSlot } from "@/lib/booking/rules";
import { todayInRome } from "@/lib/dates";
import { slotEndInstant } from "@/lib/booking/calendar";
import { roomRect, type MapRect } from "@/lib/map";
import { matchesFilters } from "./booking-filters";

const OCCUPYING = ["ACTIVE", "PENDING"] as const;

const occupantSelect = {
  kind: true,
  status: true,
  purpose: true,
  classNote: true,
  owner: { select: { id: true, displayName: true } },
  schoolClass: { select: { name: true } },
  series: { select: { coTeachers: { select: { displayName: true }, orderBy: { displayName: "asc" } } } },
} as const;

export type Occupant = {
  kind: "BOOKING" | "LESSON";
  status: string;
  purpose: string | null;
  className: string | null;
  ownerId: string;
  ownerName: string;
};

function toOccupant(b: {
  kind: "BOOKING" | "LESSON";
  status: string;
  purpose: string | null;
  classNote: string | null;
  owner: { id: string; displayName: string };
  schoolClass: { name: string } | null;
  series: { coTeachers: { displayName: string }[] } | null;
}): Occupant {
  return {
    kind: b.kind,
    status: b.status,
    purpose: b.purpose,
    className: b.schoolClass?.name ?? b.classNote,
    ownerId: b.owner.id,
    // Lezioni in compresenza: tutti i docenti, il principale per primo.
    ownerName: [b.owner.displayName, ...(b.series?.coTeachers ?? []).map((t) => t.displayName)].join(", "),
  };
}

function equipmentList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export type { AvailabilityFilters } from "./booking-filters";
import type { AvailabilityFilters } from "./booking-filters";

export type AvailabilityRow = {
  id: string;
  buildingId: string;
  floorId: string;
  /** Posizione sulla mappa del piano, se l'aula è stata posizionata. */
  rect: MapRect | null;
  discipline: { name: string; color: string } | null;
  code: string;
  name: string;
  type: RoomType;
  capacity: number | null;
  equipment: string[];
  buildingName: string;
  floorLabel: string;
  requiresApproval: boolean;
  reserved: boolean;
  state: RoomState;
  canBook: boolean;
  occupant: Occupant | null;
  notes: string | null;
};

/** Stato di tutte le aule in una data e fascia, con i filtri della pagina di disponibilità. */
export async function getAvailability(params: {
  date: string;
  timeSlotId: string;
  closed: boolean;
  role: Role;
  filters: AvailabilityFilters;
}): Promise<AvailabilityRow[]> {
  const { date, timeSlotId, closed, role, filters } = params;
  const [rooms, bookings] = await Promise.all([
    prisma.room.findMany({
      where: { active: true },
      include: { floor: { include: { building: true } }, discipline: { select: { name: true, color: true } } },
    }),
    prisma.booking.findMany({
      where: { date, timeSlotId, status: { in: [...OCCUPYING] } },
      select: { roomId: true, ...occupantSelect },
    }),
  ]);
  const byRoom = new Map(bookings.map((b) => [b.roomId, b]));

  const rows = rooms.map((room): AvailabilityRow => {
    const booking = byRoom.get(room.id) ?? null;
    const state = roomState({ room, booking, closed });
    return {
      id: room.id,
      buildingId: room.floor.buildingId,
      floorId: room.floorId,
      rect: roomRect(room),
      discipline: room.discipline,
      code: room.code,
      name: room.name,
      type: room.type,
      capacity: room.capacity,
      equipment: equipmentList(room.equipment),
      buildingName: room.floor.building.name,
      floorLabel: room.floor.label,
      requiresApproval: room.requiresApproval,
      reserved: room.bookingPolicy === "STAFF_ONLY",
      state,
      canBook: canActorBook(state, room.bookingPolicy, role),
      occupant: booking ? toOccupant(booking) : null,
      notes: room.notes,
    };
  });

  // Ordine: edificio, piano, codice.
  const sortKey = (r: (typeof rooms)[number]) =>
    `${String(r.floor.building.order).padStart(3, "0")}-${String(r.floor.order).padStart(3, "0")}-${r.code}`;
  const order = new Map(rooms.map((r) => [r.id, sortKey(r)]));
  rows.sort((a, b) => order.get(a.id)!.localeCompare(order.get(b.id)!));

  return rows.filter((row) => matchesFilters(row, filters));
}

/** Occupazione di un'aula, fascia per fascia, in una data (per il form di prenotazione). */
export async function getRoomOccupancy(roomId: string, date: string) {
  const bookings = await prisma.booking.findMany({
    where: { roomId, date, status: { in: [...OCCUPYING] } },
    select: { timeSlotId: true, ...occupantSelect },
  });
  return new Map(bookings.map((b) => [b.timeSlotId, toOccupant(b)]));
}

export async function getRoomForBooking(roomId: string) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { floor: { include: { building: true } } },
  });
  return room ? { ...room, equipment: equipmentList(room.equipment) } : null;
}

export function getActiveClasses() {
  return prisma.schoolClass.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}

export function getActiveTeachers() {
  return prisma.user.findMany({
    where: { active: true },
    orderBy: { displayName: "asc" },
    select: { id: true, displayName: true, role: true },
  });
}

export function getBuildings() {
  return prisma.building.findMany({
    orderBy: { order: "asc" },
    select: {
      id: true,
      name: true,
      floors: { orderBy: { order: "asc" }, select: { id: true, label: true, gridWidth: true, gridHeight: true } },
    },
  });
}

/**
 * Prenotazioni dell'utente, raggruppate.
 * "active": attive o in attesa non ancora terminate; "history": terminate, annullate o rifiutate.
 */
export async function getMyBookings(userId: string, view: "active" | "history", now: Date = new Date()) {
  const today = todayInRome(now);
  const rows = await prisma.booking.findMany({
    where: {
      ownerId: userId,
      kind: "BOOKING",
      ...(view === "active"
        ? // Le occorrenze delle serie attive compaiono nella scheda della serie (getMySeries).
          { status: { in: [...OCCUPYING] }, date: { gte: today }, seriesId: null }
        : { OR: [{ status: { in: ["CANCELLED", "REJECTED"] } }, { date: { lte: today } }] }),
    },
    include: {
      timeSlot: true,
      room: { include: { floor: { include: { building: true } } } },
      schoolClass: { select: { name: true } },
      cancelledBy: { select: { id: true, displayName: true } },
      createdBy: { select: { id: true, displayName: true } },
    },
  });

  const isOccupying = (status: string) => (OCCUPYING as readonly string[]).includes(status);
  const groups = groupBookings(rows).map((group) => {
    const occupying = group.rows.every((r) => isOccupying(r.status));
    return {
      ...group,
      upcoming: occupying && slotEndInstant(group.date, group.last.timeSlot.endTime) > now,
      // Un gruppo in corso (3ª già iniziata, 4ª no) resta annullabile per le ore successive.
      cancellable: group.rows.some((r) => isOccupying(r.status) && canCancelSlot(r.date, r.timeSlot.startTime, now)),
    };
  });

  return view === "active" ? groups.filter((g) => g.upcoming) : groups.filter((g) => !g.upcoming).reverse();
}

/** Serie ricorrenti dell'utente con almeno un'occorrenza ancora da svolgere, con le occorrenze raggruppate per data. */
export async function getMySeries(userId: string, now: Date = new Date()) {
  const today = todayInRome(now);
  const list = await prisma.bookingSeries.findMany({
    where: { ownerId: userId, kind: "BOOKING", status: { in: [...OCCUPYING] } },
    include: {
      room: { include: { floor: { include: { building: true } } } },
      timeSlots: { orderBy: { order: "asc" } },
      schoolClass: { select: { name: true } },
      createdBy: { select: { id: true, displayName: true } },
      bookings: {
        where: { status: { in: [...OCCUPYING] }, date: { gte: today } },
        include: { timeSlot: true },
      },
    },
  });

  return list
    .map((series) => {
      const occurrences = groupBookings(series.bookings)
        .filter((g) => slotEndInstant(g.date, g.last.timeSlot.endTime) > now)
        .map((g) => ({
          ...g,
          pending: g.rows.some((r) => r.status === "PENDING"),
          cancellable: g.rows.some((r) => canCancelSlot(r.date, r.timeSlot.startTime, now)),
        }));
      return { ...series, occurrences, nextDate: occurrences[0]?.date ?? null };
    })
    .filter((s) => s.occurrences.length > 0)
    .sort((a, b) => a.nextDate!.localeCompare(b.nextDate!));
}

/**
 * Settimana di un'aula (SPEC §6.1): lezioni, prenotazioni e richieste in attesa da lunedì a
 * venerdì, con le chiusure. Visibile a tutti gli utenti autenticati.
 */
export async function getRoomWeek(roomId: string, days: string[]) {
  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: { floor: { include: { building: true } }, discipline: { select: { name: true, color: true } } },
  });
  if (!room) return null;
  const first = days[0];
  const last = days[days.length - 1];
  const [bookings, closures] = await Promise.all([
    prisma.booking.findMany({
      where: { roomId, date: { gte: first, lte: last }, status: { in: [...OCCUPYING] } },
      select: { date: true, timeSlotId: true, ...occupantSelect },
    }),
    prisma.closureDay.findMany({ where: { startDate: { lte: last }, endDate: { gte: first } } }),
  ]);
  const occupancy = new Map(bookings.map((b) => [`${b.date}|${b.timeSlotId}`, { ...toOccupant(b), status: b.status }]));
  return { room: { ...room, equipment: equipmentList(room.equipment) }, occupancy, closures };
}

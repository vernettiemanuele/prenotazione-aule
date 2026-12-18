import "server-only";
import { prisma } from "@/lib/db";
import type { RoomFormOptions } from "./room-forms";

export async function roomFormOptions(): Promise<RoomFormOptions> {
  const [buildings, disciplines] = await Promise.all([
    prisma.building.findMany({
      orderBy: { order: "asc" },
      include: { floors: { orderBy: { order: "asc" }, select: { id: true, label: true } } },
    }),
    prisma.discipline.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return { buildings: buildings.map((b) => ({ id: b.id, name: b.name, floors: b.floors })), disciplines };
}

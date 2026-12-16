import "server-only";
import { prisma } from "@/lib/db";
import { cellKey } from "@/lib/booking/timetable";

export type TimetableCell = {
  /** Classe, classi abbinate ("1A INF + 1A ROB") o null per attività senza classe. */
  className: string | null;
  subject: string | null;
  /** Docente principale e, a seguire, quelli in compresenza. */
  teacherName: string;
  teacherId: string;
  startDate: string;
  endDate: string;
};

/**
 * Orario di un'aula in vigore da `date` in poi: per ogni cella (giorno|fascia) la prima lezione
 * non ancora terminata. Le chiavi sono quelle di cellKey(roomId, giorno, fascia).
 */
export async function getRoomTimetable(roomId: string, date: string) {
  const series = await prisma.bookingSeries.findMany({
    where: { roomId, kind: "LESSON", status: "ACTIVE", endDate: { gte: date } },
    include: {
      timeSlots: { select: { id: true } },
      owner: { select: { id: true, displayName: true } },
      coTeachers: { select: { displayName: true }, orderBy: { displayName: "asc" } },
      schoolClass: { select: { name: true } },
    },
    orderBy: { startDate: "asc" },
  });
  const cells = new Map<string, TimetableCell>();
  for (const s of series) {
    for (const slot of s.timeSlots) {
      const key = cellKey(roomId, s.weekday, slot.id);
      if (cells.has(key)) continue;
      cells.set(key, {
        className: s.schoolClass?.name ?? s.classNote ?? null,
        subject: s.purpose,
        teacherName: [s.owner.displayName, ...s.coTeachers.map((t) => t.displayName)].join(", "),
        teacherId: s.owner.id,
        startDate: s.startDate,
        endDate: s.endDate,
      });
    }
  }
  return cells;
}

export function getRoomsForSelect() {
  return prisma.room.findMany({
    where: { active: true },
    select: { id: true, code: true, name: true, floor: { select: { order: true, building: { select: { name: true, order: true } } } } },
    orderBy: { code: "asc" },
  });
}

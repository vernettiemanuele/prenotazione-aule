import "server-only";
import { prisma } from "@/lib/db";
import { parseDaysOfWeek, type SlotInfo } from "@/lib/booking/calendar";

/** Fasce orarie con i giorni già interpretati. */
export async function loadTimeSlots(): Promise<SlotInfo[]> {
  const slots = await prisma.timeSlot.findMany({ orderBy: { order: "asc" } });
  return slots.map((s) => ({ ...s, daysOfWeek: parseDaysOfWeek(s.daysOfWeek) }));
}

export async function loadSettings() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  if (!settings) throw new Error("Impostazioni mancanti: eseguire il seed (npm run db:seed).");
  return settings;
}

export function loadClosureOn(date: string) {
  return prisma.closureDay.findFirst({ where: { startDate: { lte: date }, endDate: { gte: date } } });
}

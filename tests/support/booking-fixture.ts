// Dati minimi per i test di integrazione sulle prenotazioni: impostazioni, 4 fasce,
// un laboratorio, un'aula con approvazione, l'aula magna (solo staff), due docenti e lo staff.
type Prisma = typeof import("@/lib/db").prisma;

export type FixtureIds = Record<
  "lab" | "approval" | "magna" | "rossi" | "bianchi" | "staff" | "s1" | "s2" | "s3" | "s4",
  string
>;

export async function seedBookingFixture(prisma: Prisma): Promise<FixtureIds> {
  const ids = {} as FixtureIds;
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
  const room = (data: { name: string; code: string; requiresApproval?: boolean; bookingPolicy?: "STAFF_ONLY" }) =>
    prisma.room.create({ data: { type: "LAB", floorId: floor.id, ...data } });
  ids.lab = (await room({ name: "Lab 1", code: "L1" })).id;
  ids.approval = (await room({ name: "Lab chimica", code: "LC", requiresApproval: true })).id;
  ids.magna = (await room({ name: "Aula magna", code: "AM", bookingPolicy: "STAFF_ONLY" })).id;
  const user = (username: string, displayName: string, role: "TEACHER" | "STAFF" = "TEACHER") =>
    prisma.user.create({ data: { username, displayName, role } });
  ids.rossi = (await user("m.rossi", "Mario Rossi")).id;
  ids.bianchi = (await user("l.bianchi", "Laura Bianchi")).id;
  ids.staff = (await user("staff", "Segreteria", "STAFF")).id;
  return ids;
}

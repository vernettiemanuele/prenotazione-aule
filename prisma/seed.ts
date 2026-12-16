// Seed del database (SPEC §11). Idempotente: si può rieseguire senza duplicare dati
// né cambiare le password già impostate.
//
// Variabili d'ambiente:
//   SEED_ADMIN_PASSWORD  password iniziale dell'admin (default: generata e stampata in console)
//   SEED_DEMO_PASSWORD   password degli utenti di prova (default: "prova-delpozzo")
//   SEED_DEMO_USERS      "false" per non creare gli utenti di prova (es. in produzione)
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { createPrismaClient } from "../lib/prisma-client";
import { addDays, closureOn, isoWeekday, parseDaysOfWeek, slotsForDate } from "../lib/booking/calendar";
import { planSeries } from "../lib/booking/series";
import { lessonDates } from "../lib/booking/timetable";
import { todayInRome } from "../lib/dates";
import { generateTemporaryPassword, hashPassword } from "../lib/auth/password";
import { BUILDINGS, CLASSES, CLOSURES, DEMO_USERS, DISCIPLINES, SETTINGS, TIME_SLOTS } from "./seed-data";

const prisma = createPrismaClient();

async function seedUsers() {
  const existingAdmin = await prisma.user.findUnique({ where: { username: "admin" } });
  if (!existingAdmin) {
    const password = process.env.SEED_ADMIN_PASSWORD || generateTemporaryPassword();
    await prisma.user.create({
      data: {
        username: "admin",
        displayName: "Amministratore",
        role: "ADMIN",
        passwordHash: await hashPassword(password),
        mustChangePassword: true,
      },
    });
    console.log("\n  Utente admin creato.");
    console.log(`  Username: admin   Password temporanea: ${password}`);
    console.log("  Al primo accesso verrà chiesto di cambiarla.\n");
  }

  if (process.env.SEED_DEMO_USERS === "false") return;

  const demoPassword = process.env.SEED_DEMO_PASSWORD || "prova-delpozzo";
  const demoHash = await hashPassword(demoPassword);
  let created = 0;
  for (const user of DEMO_USERS) {
    const exists = await prisma.user.findUnique({ where: { username: user.username } });
    if (exists) continue;
    await prisma.user.create({ data: { ...user, passwordHash: demoHash, mustChangePassword: false } });
    created++;
  }
  if (created > 0) {
    console.log(`  Utenti di prova: ${DEMO_USERS.map((u) => u.username).join(", ")} — password: ${demoPassword}\n`);
  }
}

async function seedCalendar() {
  await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: { id: 1, ...SETTINGS } });

  for (const slot of TIME_SLOTS) {
    await prisma.timeSlot.upsert({ where: { order: slot.order }, update: {}, create: slot });
  }

  if ((await prisma.closureDay.count()) === 0) {
    await prisma.closureDay.createMany({ data: CLOSURES });
  }

  for (const roomType of ["CLASSROOM", "LAB", "GYM", "MEETING_ROOM", "OTHER"] as const) {
    await prisma.weeklyLimit.upsert({ where: { roomType }, update: {}, create: { roomType, maxHoursPerWeek: null } });
  }

  for (const schoolClass of CLASSES) {
    await prisma.schoolClass.upsert({ where: { name: schoolClass.name }, update: {}, create: schoolClass });
  }
}

async function seedSpaces() {
  const disciplineIds = new Map<string, string>();
  for (const [name, color] of Object.entries(DISCIPLINES)) {
    const discipline = await prisma.discipline.upsert({ where: { name }, update: {}, create: { name, color } });
    disciplineIds.set(name, discipline.id);
  }

  let roomCount = 0;
  for (const [buildingIndex, building] of BUILDINGS.entries()) {
    const savedBuilding = await prisma.building.upsert({
      where: { code: building.code },
      update: {},
      create: { code: building.code, name: building.name, order: buildingIndex },
    });

    for (const [floorIndex, floor] of building.floors.entries()) {
      const savedFloor = await prisma.floor.upsert({
        where: { buildingId_level: { buildingId: savedBuilding.id, level: floor.level } },
        update: {},
        create: {
          buildingId: savedBuilding.id,
          level: floor.level,
          label: floor.label,
          order: floorIndex,
          gridWidth: floor.grid[0],
          gridHeight: floor.grid[1],
        },
      });

      for (const room of floor.rooms) {
        const type = room.type ?? "CLASSROOM";
        const [mapX, mapY, mapWidth, mapHeight] = room.map;
        await prisma.room.upsert({
          where: { code: room.code },
          update: {},
          create: {
            code: room.code,
            name: room.name ?? `Aula ${room.code}`,
            type,
            floorId: savedFloor.id,
            disciplineId: room.discipline ? disciplineIds.get(room.discipline) : null,
            capacity: room.capacity ?? (type === "LAB" ? 24 : 28),
            equipment: room.equipment ?? (type === "CLASSROOM" ? ["LIM"] : []),
            bookingPolicy: room.bookingPolicy ?? "ALL",
            requiresApproval: room.requiresApproval ?? false,
            notes: room.notes,
            mapX,
            mapY,
            mapWidth,
            mapHeight,
          },
        });
        roomCount++;
      }
    }
  }
  console.log(`  Spazi: ${BUILDINGS.length} edifici, ${roomCount} aule.`);
}

// Prenotazioni di esempio nei prossimi giorni di scuola, solo con gli utenti di prova
// e solo se il DB non ha ancora prenotazioni: un piccolo orario curricolare,
// alcune prenotazioni singole (una in attesa) e una serie settimanale.
async function seedDemoBookings() {
  if (process.env.SEED_DEMO_USERS === "false") return;
  if ((await prisma.booking.count()) > 0) return;

  const [users, rooms, classes, slotRows, closures, settings] = await Promise.all([
    prisma.user.findMany({ where: { username: { in: DEMO_USERS.map((u) => u.username) } } }),
    prisma.room.findMany({ where: { code: { in: ["01SI", "02SI", "03SI", "12SI", "79L1"] } } }),
    prisma.schoolClass.findMany(),
    prisma.timeSlot.findMany(),
    prisma.closureDay.findMany(),
    prisma.settings.findUniqueOrThrow({ where: { id: 1 } }),
  ]);
  const user = (username: string) => users.find((u) => u.username === username);
  const room = (code: string) => rooms.find((r) => r.code === code);
  const classId = (name: string) => classes.find((c) => c.name === name)?.id ?? null;
  const slots = slotRows.map((s) => ({ ...s, daysOfWeek: parseDaysOfWeek(s.daysOfWeek) }));
  const staff = user("staff");
  if (!staff || rooms.length < 5) return;

  // I primi tre giorni di scuola a partire da domani (o dall'inizio dell'anno scolastico).
  const days: string[] = [];
  let day = [addDays(todayInRome(), 1), settings.schoolYearStart].sort()[1];
  while (days.length < 3 && day <= settings.schoolYearEnd) {
    if (slotsForDate(slots, day).length > 0 && !closureOn(closures, day)) days.push(day);
    day = addDays(day, 1);
  }
  if (days.length === 0) return;

  // Slot già occupati, per non creare doppioni tra lezioni, prenotazioni e serie di esempio.
  const taken = new Set<string>();
  const key = (roomId: string, date: string, slotId: string) => `${roomId}|${date}|${slotId}`;
  let count = 0;

  // Orario curricolare di esempio: una serie LESSON per cella (aula + giorno + fascia),
  // per tutto l'anno, nei giorni della settimana delle prime date di esempio.
  const lessons = [
    { room: "02SI", weekday: isoWeekday(days[0]), orders: [1, 2], teacher: "l.bianchi", className: "4A INF" },
    { room: "12SI", weekday: isoWeekday(days[1] ?? days[0]), orders: [1, 2, 3], teacher: "g.verdi", className: "1A INF" },
    { room: "01SI", weekday: 1, orders: [1, 2], teacher: "m.rossi", className: "5A INF" },
  ];
  for (const lesson of lessons) {
    const teacher = user(lesson.teacher);
    const target = room(lesson.room);
    if (!teacher || !target) continue;
    for (const slot of slots.filter((s) => lesson.orders.includes(s.order))) {
      const { startDate, dates } = lessonDates({
        weekday: lesson.weekday,
        slot,
        fromDate: settings.schoolYearStart,
        endDate: settings.lastLessonDay,
        closures,
      });
      const series = await prisma.bookingSeries.create({
        data: {
          kind: "LESSON",
          roomId: target.id,
          ownerId: teacher.id,
          createdById: staff.id,
          weekday: lesson.weekday,
          startDate,
          endDate: settings.lastLessonDay,
          classId: classId(lesson.className),
          timeSlots: { connect: [{ id: slot.id }] },
        },
      });
      await prisma.booking.createMany({
        data: dates.map((date) => ({
          kind: "LESSON" as const,
          roomId: target.id,
          timeSlotId: slot.id,
          date,
          ownerId: teacher.id,
          createdById: staff.id,
          seriesId: series.id,
          classId: series.classId,
        })),
      });
      dates.forEach((d) => taken.add(key(target.id, d, slot.id)));
      count += dates.length;
    }
  }

  type Demo = {
    day: number;
    room: string;
    orders: number[];
    owner: string;
    status?: "PENDING";
    className: string | null;
    purpose: string | null;
  };
  const demo: Demo[] = [
    { day: 0, room: "01SI", orders: [3, 4], owner: "m.rossi", className: "3A INF", purpose: "Esercitazione di programmazione" },
    { day: 0, room: "03SI", orders: [2], owner: "g.verdi", className: "3A CHI", purpose: "Verifica al computer" },
    { day: 0, room: "79L1", orders: [5], owner: "l.bianchi", status: "PENDING", className: "5A INF", purpose: "Esperienza di laboratorio" },
    { day: 1, room: "01SI", orders: [5, 6], owner: "l.bianchi", className: "4A INF", purpose: "Lavoro di gruppo" },
    { day: 2, room: "02SI", orders: [4], owner: "m.rossi", className: "5A INF", purpose: "Simulazione seconda prova" },
  ];

  for (const item of demo) {
    const date = days[item.day];
    const owner = user(item.owner);
    const target = room(item.room);
    if (!date || !owner || !target) continue;
    const daySlots = slotsForDate(slots, date).filter((s) => item.orders.includes(s.order));
    if (daySlots.some((s) => taken.has(key(target.id, date, s.id)))) continue;
    const batchId = randomUUID();
    await prisma.booking.createMany({
      data: daySlots.map((slot) => ({
        roomId: target.id,
        timeSlotId: slot.id,
        date,
        ownerId: owner.id,
        createdById: owner.id,
        batchId,
        classId: item.className ? classId(item.className) : null,
        purpose: item.purpose,
        status: item.status ?? "ACTIVE",
      })),
    });
    daySlots.forEach((s) => taken.add(key(target.id, date, s.id)));
    count += daySlots.length;
  }

  // Una serie settimanale di Laura Bianchi fino all'ultimo giorno di lezione.
  const bianchi = user("l.bianchi");
  const lab3 = room("03SI");
  if (bianchi && lab3 && days[1]) {
    const seriesSlots = slots.filter((s) => s.order === 5 || s.order === 6);
    const plan = planSeries({ startDate: days[1], endDate: settings.lastLessonDay, slots: seriesSlots, closures });
    const free = plan.dates.filter((d) => seriesSlots.every((s) => !taken.has(key(lab3.id, d, s.id))));
    const series = await prisma.bookingSeries.create({
      data: {
        roomId: lab3.id,
        ownerId: bianchi.id,
        createdById: bianchi.id,
        weekday: isoWeekday(days[1]),
        startDate: days[1],
        endDate: settings.lastLessonDay,
        classId: classId("3A CHI"),
        purpose: "Laboratorio di informatica per chimica",
        timeSlots: { connect: seriesSlots.map((s) => ({ id: s.id })) },
      },
    });
    await prisma.booking.createMany({
      data: free.flatMap((date) => {
        const batchId = randomUUID();
        return seriesSlots.map((slot) => ({
          roomId: lab3.id,
          timeSlotId: slot.id,
          date,
          ownerId: bianchi.id,
          createdById: bianchi.id,
          seriesId: series.id,
          batchId,
          classId: series.classId,
          purpose: series.purpose,
        }));
      }),
    });
    count += free.length * seriesSlots.length;
  }

  console.log(`  Prenotazioni di esempio: ${count} ore tra ${days.map((d) => d.split("-").reverse().join("/")).join(", ")}.`);
}

async function main() {
  await seedUsers();
  await seedCalendar();
  await seedSpaces();
  await seedDemoBookings();
  console.log("  Seed completato.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

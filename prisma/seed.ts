// Seed del database (SPEC §11). Idempotente: si può rieseguire senza duplicare dati
// né cambiare le password già impostate.
//
// Variabili d'ambiente:
//   SEED_ADMIN_PASSWORD  password iniziale dell'admin (default: generata e stampata in console)
//   SEED_DEMO_PASSWORD   password degli utenti di prova (default: "prova-delpozzo")
//   SEED_DEMO_USERS      "false" per non creare gli utenti di prova (es. in produzione)
import "dotenv/config";
import { createPrismaClient } from "../lib/prisma-client";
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

async function main() {
  await seedUsers();
  await seedCalendar();
  await seedSpaces();
  // Prenotazioni, serie, lezioni e richieste in attesa di esempio si aggiungono
  // con le fasi che introducono la relativa logica (2–5).
  console.log("  Seed completato.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

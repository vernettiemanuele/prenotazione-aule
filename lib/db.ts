import "server-only";
import { createPrismaClient } from "./prisma-client";

// Un solo client per processo (in sviluppo l'HMR ricarica i moduli).
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createPrismaClient> };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

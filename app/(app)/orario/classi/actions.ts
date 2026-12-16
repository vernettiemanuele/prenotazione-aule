"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { normalizeClassName } from "@/lib/booking/timetable";

export type ClassFormState = { errors?: string[]; done?: string };

const classSchema = z.object({
  name: z.string().trim().min(1, "Indica il nome della classe.").max(40, "Massimo 40 caratteri."),
  track: z.string().trim().max(60).optional(),
  year: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || /^[1-5]$/.test(v), "L'anno va da 1 a 5."),
});

export async function createClassAction(_prev: ClassFormState, formData: FormData): Promise<ClassFormState> {
  const user = await requireRole("STAFF");
  const parsed = classSchema.safeParse({
    name: formData.get("name") ?? "",
    track: formData.get("track") ?? "",
    year: formData.get("year") ?? "",
  });
  if (!parsed.success) return { errors: parsed.error.issues.map((i) => i.message) };

  const name = normalizeClassName(parsed.data.name);
  const existing = await prisma.schoolClass.findMany({ select: { name: true } });
  if (existing.some((c) => normalizeClassName(c.name) === name)) return { errors: [`La classe ${name} esiste già.`] };

  const created = await prisma.schoolClass.create({
    data: { name, track: parsed.data.track || null, year: parsed.data.year ? Number(parsed.data.year) : null },
  });
  await writeAuditLog({ userId: user.id, action: "CLASS_UPDATED", entityType: "SchoolClass", entityId: created.id, details: { name, created: true } });
  revalidatePath("/orario/classi");
  return { done: `Classe ${name} aggiunta.` };
}

/** Attiva o disattiva una classe (al cambio d'anno si disattivano le vecchie). */
export async function toggleClassAction(formData: FormData) {
  const user = await requireRole("STAFF");
  const id = String(formData.get("id") ?? "");
  const schoolClass = await prisma.schoolClass.findUnique({ where: { id } });
  if (!schoolClass) return;
  await prisma.schoolClass.update({ where: { id }, data: { active: !schoolClass.active } });
  await writeAuditLog({
    userId: user.id,
    action: "CLASS_UPDATED",
    entityType: "SchoolClass",
    entityId: id,
    details: { name: schoolClass.name, active: !schoolClass.active },
  });
  revalidatePath("/orario/classi");
}

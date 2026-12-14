import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Amministrazione" };

export default async function AdminPage() {
  await requireRole("ADMIN");

  const [users, rooms, timeSlots, closures, classes] = await Promise.all([
    prisma.user.count({ where: { active: true } }),
    prisma.room.count({ where: { active: true } }),
    prisma.timeSlot.count(),
    prisma.closureDay.count(),
    prisma.schoolClass.count({ where: { active: true } }),
  ]);

  const stats = [
    ["Utenti attivi", users],
    ["Aule attive", rooms],
    ["Fasce orarie", timeSlots],
    ["Periodi di chiusura", closures],
    ["Classi attive", classes],
  ] as const;

  return (
    <ComingSoon title="Amministrazione" phase={7}>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-md border border-slate-200 bg-white p-3">
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </ComingSoon>
  );
}

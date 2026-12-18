import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ComingSoon } from "@/components/coming-soon";
import { ButtonLink } from "@/components/ui";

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
          <div key={label} className="rounded-lg border border-line bg-white p-4">
            <dt className="text-[13px] font-semibold text-muted">{label}</dt>
            <dd className="mt-1 text-[28px] font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-5">
        <ButtonLink href="/admin/mappa" variant="secondary">
          Mappa delle aule: posizionamento
        </ButtonLink>
      </div>
    </ComingSoon>
  );
}

import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Alert } from "@/components/ui";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Disponibilità" };

export default async function AvailabilityPage({ searchParams }: PageProps<"/disponibilita">) {
  await requireUser();
  const { password } = await searchParams;

  // Anteprima degli spazi caricati, in attesa della vista di disponibilità (fase 2).
  const buildings = await prisma.building.findMany({
    orderBy: { order: "asc" },
    include: {
      floors: {
        orderBy: { order: "asc" },
        include: { _count: { select: { rooms: { where: { active: true } } } } },
      },
    },
  });

  return (
    <div className="space-y-4">
      {password === "aggiornata" ? <Alert kind="success">Password aggiornata.</Alert> : null}
      <ComingSoon title="Disponibilità aule" phase={2}>
        <h2 className="pt-2 text-lg font-semibold">Spazi registrati</h2>
        <ul className="space-y-2">
          {buildings.map((building) => (
            <li key={building.id}>
              <span className="font-medium">{building.name}</span>
              <ul className="ml-5 list-disc text-slate-700">
                {building.floors.map((floor) => (
                  <li key={floor.id}>
                    {floor.label}: {floor._count.rooms} {floor._count.rooms === 1 ? "aula" : "aule"}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </ComingSoon>
    </div>
  );
}

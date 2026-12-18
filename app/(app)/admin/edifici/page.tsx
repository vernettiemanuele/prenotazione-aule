import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui";
import { BuildingForm, DisciplineForm, FloorForm } from "./structure-forms";

export const metadata: Metadata = { title: "Edifici e discipline" };

export default async function StructurePage() {
  await requireRole("ADMIN");
  const [buildings, disciplines] = await Promise.all([
    prisma.building.findMany({
      orderBy: { order: "asc" },
      include: { floors: { orderBy: { order: "asc" }, include: { _count: { select: { rooms: true } } } } },
    }),
    prisma.discipline.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { rooms: true } } } }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Edifici e discipline"
        subtitle="Edifici e piani compaiono nei filtri e nella mappa; i colori delle discipline nel livello «Discipline» della mappa."
      />

      <Card className="flex flex-col gap-5 p-5">
        <h2 className="text-lg font-bold">Edifici e piani</h2>
        {buildings.map((b) => (
          <section key={b.id} aria-label={b.name} className="flex flex-col gap-3 rounded-md border border-line p-4">
            <BuildingForm building={{ id: b.id, name: b.name, code: b.code, order: b.order }} />
            <div className="ml-4 flex flex-col gap-2 border-l-2 border-line-soft pl-4">
              {b.floors.map((f) => (
                <FloorForm key={f.id} buildingId={b.id} floor={{ id: f.id, label: f.label, level: f.level }} roomCount={f._count.rooms} />
              ))}
              <p className="mt-1 text-[13px] font-semibold text-ink-soft">Aggiungi un piano</p>
              <FloorForm buildingId={b.id} />
            </div>
          </section>
        ))}
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold">Nuovo edificio</h3>
          <BuildingForm />
        </div>
        <p className="text-[13px] text-muted">Livello: 0 = piano terra, 1 = primo piano, -1 = seminterrato. Le dimensioni della griglia si impostano nella pagina Mappa.</p>
      </Card>

      <Card className="flex flex-col gap-3 p-5">
        <h2 className="text-lg font-bold">Discipline</h2>
        {disciplines.map((d) => (
          <DisciplineForm key={d.id} discipline={{ id: d.id, name: d.name, color: d.color }} roomCount={d._count.rooms} />
        ))}
        <h3 className="mt-2 font-semibold">Nuova disciplina</h3>
        <DisciplineForm />
      </Card>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { ButtonLink, Card, PageHeader, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Aule" };

const SELECT = "h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink";

export default async function RoomsAdminPage({ searchParams }: PageProps<"/admin/aule">) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 60) : "";
  const buildingId = typeof params.edificio === "string" ? params.edificio : "";
  const type = typeof params.tipo === "string" && params.tipo in ROOM_TYPE_LABELS ? (params.tipo as keyof typeof ROOM_TYPE_LABELS) : undefined;

  const [buildings, rooms] = await Promise.all([
    prisma.building.findMany({ orderBy: { order: "asc" } }),
    prisma.room.findMany({
      where: {
        ...(buildingId ? { floor: { buildingId } } : {}),
        ...(type ? { type } : {}),
        ...(q ? { OR: [{ name: { contains: q } }, { code: { contains: q.toUpperCase() } }] } : {}),
      },
      include: { floor: { include: { building: true } }, discipline: true },
      orderBy: [{ floor: { building: { order: "asc" } } }, { floor: { order: "asc" } }, { code: "asc" }],
    }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Aule"
        subtitle="Aule e laboratori con disciplina, posti, attrezzatura e regole di prenotazione."
        actions={<ButtonLink href="/admin/aule/nuova">Nuova aula</ButtonLink>}
      />
      <Card className="p-4">
        <AutoSubmitForm action="/admin/aule" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Cerca
            <input type="search" name="q" defaultValue={q} placeholder="Nome o codice" className={`${SELECT} w-56 px-3`} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Edificio
            <select name="edificio" defaultValue={buildingId} className={SELECT}>
              <option value="">Tutti</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Tipo
            <select name="tipo" defaultValue={type ?? ""} className={SELECT}>
              <option value="">Tutti</option>
              {Object.entries(ROOM_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonClass("secondary")}>
            Cerca
          </button>
        </AutoSubmitForm>
      </Card>

      <p className="text-sm text-ink-soft">{rooms.length === 1 ? "1 aula" : `${rooms.length} aule`}</p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
          <caption className="sr-only">Elenco delle aule</caption>
          <thead>
            <tr className="bg-subtle text-left text-[13px] text-ink-soft">
              {["Aula", "Posizione", "Tipo", "Disciplina", "Posti", "Regole"].map((h) => (
                <th key={h} scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => {
              const rules = [
                !r.active ? "disattivata" : null,
                r.active && !r.bookable ? "non prenotabile" : null,
                r.bookingPolicy === "STAFF_ONLY" ? "solo staff" : null,
                r.requiresApproval ? "con approvazione" : null,
                r.mapX === null ? "non sulla mappa" : null,
              ].filter(Boolean);
              return (
                <tr key={r.id} className={`[&:last-child>*]:border-b-0 ${r.active ? "" : "text-muted"}`}>
                  <th scope="row" className="border-b border-line-soft px-3.5 py-2.5 text-left font-normal">
                    <Link href={`/admin/aule/${r.id}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                      {r.code}
                    </Link>{" "}
                    {r.name}
                  </th>
                  <td className="border-b border-line-soft px-3.5 py-2.5 text-ink-soft">
                    {r.floor.building.name}, {r.floor.label.toLowerCase()}
                  </td>
                  <td className="border-b border-line-soft px-3.5 py-2.5">{ROOM_TYPE_LABELS[r.type]}</td>
                  <td className="border-b border-line-soft px-3.5 py-2.5">
                    {r.discipline ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span aria-hidden className="size-3 rounded-sm border border-line" style={{ background: r.discipline.color }} />
                        {r.discipline.name}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="border-b border-line-soft px-3.5 py-2.5 tabular-nums">{r.capacity ?? "—"}</td>
                  <td className="border-b border-line-soft px-3.5 py-2.5 text-ink-soft">{rules.length ? rules.join(", ") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

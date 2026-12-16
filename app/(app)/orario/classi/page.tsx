import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { buttonClass, Card, PageHeader, SectionTitle } from "@/components/ui";
import { toggleClassAction } from "./actions";
import { NewClassForm } from "./new-class-form";

export const metadata: Metadata = { title: "Classi" };

export default async function ClassesPage() {
  await requireRole("STAFF");
  const classes = await prisma.schoolClass.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    include: { _count: { select: { series: { where: { kind: "LESSON", status: "ACTIVE" } } } } },
  });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Classi"
        subtitle="Usate nelle prenotazioni e nell'orario. L'import dell'orario aggiunge da solo quelle mancanti."
      />
      <Card className="p-5">
        <NewClassForm />
      </Card>

      <SectionTitle>Elenco ({classes.length})</SectionTitle>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
          <thead>
            <tr className="bg-subtle text-left text-[13px] text-ink-soft">
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Classe</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Indirizzo</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Anno</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Ore in orario</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Stato</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5">
                <span className="sr-only">Azione</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {classes.map((c) => (
              <tr key={c.id} className={`[&:last-child>*]:border-b-0 ${c.active ? "" : "text-muted"}`}>
                <th scope="row" className="border-b border-line-soft px-3.5 py-2.5 text-left font-semibold">
                  {c.name}
                </th>
                <td className="border-b border-line-soft px-3.5 py-2.5">{c.track ?? "—"}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5">{c.year ?? "—"}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5">{c._count.series}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5">{c.active ? "Attiva" : "Disattivata"}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5 text-right">
                  <form action={toggleClassAction}>
                    <input type="hidden" name="id" value={c.id} />
                    <button
                      type="submit"
                      className={buttonClass("secondary", "sm")}
                      aria-label={`${c.active ? "Disattiva" : "Riattiva"} ${c.name}`}
                    >
                      {c.active ? "Disattiva" : "Riattiva"}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

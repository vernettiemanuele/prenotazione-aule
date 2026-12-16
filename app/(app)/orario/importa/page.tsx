import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { loadSettings } from "@/lib/server/calendar-data";
import { earliestTimetableDate } from "@/lib/server/timetable-service";
import { Card, PageHeader } from "@/components/ui";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Importa orario" };

export default async function ImportTimetablePage() {
  await requireRole("STAFF");
  const settings = await loadSettings();
  const earliest = [earliestTimetableDate(), settings.schoolYearStart].sort()[1];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Importa l'orario" subtitle="Sostituisce tutto l'orario curricolare a partire da una data." />
      <div className="grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <Card className="p-5">
          <ImportForm defaultDate={earliest} minDate={earliest} maxDate={settings.lastLessonDay} />
        </Card>
        <Card className="flex flex-col gap-3 p-5 text-sm text-ink-soft">
          <h2 className="font-bold text-ink">Formato del file</h2>
          <p>Una riga per ogni ora di lezione, campi separati da punto e virgola:</p>
          <pre className="overflow-x-auto rounded-md bg-subtle p-3 font-mono text-[13px] text-ink">
            {"aula;giorno;fascia;classe;docente\n01SI;lun;3;4A INF;m.rossi\n01SI;lun;4ª ora;4A INF;m.rossi"}
          </pre>
          <ul className="list-disc pl-5">
            <li>
              <strong>aula</strong>: codice (es. 01SI)
            </li>
            <li>
              <strong>giorno</strong>: lun, mar, mer, gio, ven
            </li>
            <li>
              <strong>fascia</strong>: numero o etichetta (3, «3ª ora»)
            </li>
            <li>
              <strong>classe</strong>: se non esiste viene creata
            </li>
            <li>
              <strong>docente</strong>: username o email
            </li>
          </ul>
          <p>
            L&apos;intestazione è facoltativa; le righe che iniziano con <code>#</code> sono ignorate. Se anche una sola riga è
            in errore l&apos;orario non viene modificato.
          </p>
        </Card>
      </div>
    </div>
  );
}

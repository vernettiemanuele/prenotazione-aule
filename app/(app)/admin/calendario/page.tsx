import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { addDays, parseDaysOfWeek } from "@/lib/booking/calendar";
import { formatDateIt, todayInRome } from "@/lib/dates";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { loadSettings } from "@/lib/server/calendar-data";
import { Card, PageHeader } from "@/components/ui";
import { DeleteClosureButton, LimitsForm, NewClosureForm, NewSlotForm, SettingsForm, SlotDeactivateForm, SlotEditForm } from "./calendar-forms";

export const metadata: Metadata = { title: "Calendario" };

const DAY_NAMES = ["", "lun", "mar", "mer", "gio", "ven", "sab", "dom"];

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {intro ? <p className="mt-1 text-sm text-ink-soft">{intro}</p> : null}
      </div>
      {children}
    </Card>
  );
}

export default async function CalendarAdminPage() {
  await requireRole("ADMIN");
  const today = todayInRome();
  const [settings, slots, closures, limits] = await Promise.all([
    loadSettings(),
    prisma.timeSlot.findMany({ orderBy: { order: "asc" } }),
    prisma.closureDay.findMany({ where: { endDate: { gte: addDays(today, -30) } }, orderBy: { startDate: "asc" } }),
    prisma.weeklyLimit.findMany(),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Calendario"
        subtitle="Date dell'anno scolastico, fasce orarie, giorni di chiusura e limiti settimanali. Se una modifica tocca prenotazioni già fatte, prima di salvarla vedi quali verranno annullate."
      />

      <Section id="anno" title="Anno scolastico">
        <SettingsForm settings={settings} />
      </Section>

      <Section
        id="chiusure"
        title="Giorni di chiusura"
        intro="Vacanze, festività, elezioni: nessuno può prenotare in questi giorni e le ricorrenze li saltano."
      >
        {closures.length ? (
          <ul className="divide-y divide-line-soft rounded-md border border-line">
            {closures.map((c) => {
              const period = c.startDate === c.endDate ? formatDateIt(c.startDate) : `dal ${formatDateIt(c.startDate)} al ${formatDateIt(c.endDate)}`;
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 px-3.5 py-2">
                  <span className="text-sm">
                    <strong>{c.reason}</strong> <span className="text-ink-soft">— {period}</span>
                  </span>
                  <DeleteClosureButton id={c.id} label={`${c.reason}, ${period}`} />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Nessuna chiusura in programma.</p>
        )}
        <p className="text-[13px] text-muted">
          Eliminando una chiusura le lezioni dell&apos;orario di quei giorni non vengono ricreate: per ripristinarle reimporta
          l&apos;orario da quella data.
        </p>
        <h3 className="font-semibold">Nuova chiusura</h3>
        <NewClosureForm />
      </Section>

      <Section
        id="fasce"
        title="Fasce orarie"
        intro="Le «ore» in cui si prenota. Una fascia già usata non si elimina e non cambia orario: si disattiva da una data in poi."
      >
        <ul className="flex flex-col gap-2">
          {slots.map((s) => {
            const days = parseDaysOfWeek(s.daysOfWeek);
            const ended = s.validUntil && s.validUntil < today;
            return (
              <li key={s.id}>
                <details className="group rounded-md border border-line">
                  <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5">
                    <strong className="min-w-16">{s.label}</strong>
                    <span className="tabular-nums">
                      {s.startTime}–{s.endTime}
                    </span>
                    <span className="text-sm text-ink-soft">{days.map((d) => DAY_NAMES[d]).join(", ")}</span>
                    <span className="text-sm text-ink-soft">
                      {s.validUntil
                        ? ended
                          ? `disattivata dal ${formatDateIt(addDays(s.validUntil, 1))}`
                          : `si disattiva dal ${formatDateIt(addDays(s.validUntil, 1))}`
                        : s.validFrom && s.validFrom > today
                          ? `attiva dal ${formatDateIt(s.validFrom)}`
                          : "attiva"}
                    </span>
                  </summary>
                  <div className="flex flex-col gap-5 border-t border-line-soft p-4">
                    <SlotEditForm slot={{ id: s.id, label: s.label, startTime: s.startTime, endTime: s.endTime, daysOfWeek: days, validUntil: s.validUntil }} />
                    {!s.validUntil ? <SlotDeactivateForm slotId={s.id} minDate={addDays(today, 1)} /> : null}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
        <h3 className="font-semibold">Nuova fascia</h3>
        <NewSlotForm />
      </Section>

      <Section
        id="limiti"
        title="Limiti settimanali per docente"
        intro="Ore prenotabili da ogni docente in una settimana, per tipo di aula. Chi supera il limite non viene bloccato: la richiesta va in approvazione. Staff e amministratori sono esenti."
      >
        <LimitsForm
          types={Object.entries(ROOM_TYPE_LABELS).map(([type, label]) => ({ type, label }))}
          limits={Object.fromEntries(limits.map((l) => [l.roomType, l.maxHoursPerWeek]))}
        />
      </Section>
    </div>
  );
}

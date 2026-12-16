import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { isIsoDate } from "@/lib/dates";
import { loadSettings, loadTimeSlots } from "@/lib/server/calendar-data";
import { getActiveClasses, getActiveTeachers } from "@/lib/server/booking-queries";
import { getRoomsForSelect, getRoomTimetable } from "@/lib/server/timetable-queries";
import { earliestTimetableDate } from "@/lib/server/timetable-service";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { Card, PageHeader } from "@/components/ui";
import { TimetableEditor } from "./timetable-editor";

export const metadata: Metadata = { title: "Orario lezioni" };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TimetablePage({ searchParams }: PageProps<"/orario">) {
  await requireRole("STAFF");
  const params = await searchParams;
  const [rooms, settings, slots, classes, teachers] = await Promise.all([
    getRoomsForSelect(),
    loadSettings(),
    loadTimeSlots(),
    getActiveClasses(),
    getActiveTeachers(),
  ]);

  rooms.sort(
    (a, b) =>
      a.floor.building.order - b.floor.building.order || a.floor.order - b.floor.order || a.code.localeCompare(b.code),
  );
  const room = rooms.find((r) => r.id === first(params.aula)) ?? rooms[0];

  const earliest = [earliestTimetableDate(), settings.schoolYearStart].sort()[1];
  const requested = first(params.dal);
  const fromDate = requested && isIsoDate(requested) && requested >= earliest ? requested : earliest;

  const buildings = [...new Set(rooms.map((r) => r.floor.building.name))];
  const weekdays = [1, 2, 3, 4, 5, 6].filter((d) => d <= 5 || slots.some((s) => s.daysOfWeek.includes(d)));
  const cells = room ? await getRoomTimetable(room.id, fromDate) : new Map();
  const cellRecord = Object.fromEntries(
    [...cells.entries()].map(([key, cell]) => [key.split("|").slice(1).join("|"), cell]),
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Orario per aula"
        subtitle="Le lezioni curricolari bloccano l'aula: in quelle ore non è mai prenotabile."
      />

      <Card className="p-4">
        <AutoSubmitForm action="/orario" className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Aula
            <select
              name="aula"
              defaultValue={room?.id}
              className="h-11 min-w-72 rounded-md border border-control bg-white px-2.5 text-[15px] font-normal text-ink"
            >
              {buildings.map((b) => (
                <optgroup key={b} label={b}>
                  {rooms
                    .filter((r) => r.floor.building.name === b)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Modifiche valide dal
            <input
              type="date"
              name="dal"
              min={earliest}
              max={settings.lastLessonDay}
              defaultValue={fromDate}
              className="h-11 rounded-md border border-control bg-white px-3 text-[15px] font-normal text-ink"
            />
          </label>
          <button type="submit" className="sr-only focus:not-sr-only">
            Mostra
          </button>
        </AutoSubmitForm>
      </Card>

      {room ? (
        <TimetableEditor
          key={`${room.id}-${fromDate}`}
          roomId={room.id}
          roomName={room.name}
          fromDate={fromDate}
          weekdays={weekdays}
          slots={slots}
          cells={cellRecord}
          classes={classes.map((c) => c.name)}
          teachers={teachers}
        />
      ) : (
        <Card className="p-6">
          <p className="text-ink-soft">Nessuna aula attiva.</p>
        </Card>
      )}
    </div>
  );
}

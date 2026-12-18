import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { canBookRoomWithPolicy } from "@/lib/auth/permissions";
import {
  addDays,
  closureOn,
  dateParts,
  isSlotActiveOn,
  schoolWeekOf,
  slotStartInstant,
} from "@/lib/booking/calendar";
import { roomState, type RoomState } from "@/lib/booking/status";
import { formatDateIt, isIsoDate, todayInRome } from "@/lib/dates";
import { loadTimeSlots } from "@/lib/server/calendar-data";
import { expireStaleRequests } from "@/lib/server/approval-service";
import { getRoomWeek } from "@/lib/server/booking-queries";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { buttonClass, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Settimana dell'aula" };

const CELL_TONES: Record<RoomState, string> = {
  free: "",
  lesson: "bg-lesson-bg border-lesson-line text-lesson-ink",
  busy: "bg-busy-bg border-busy-line text-busy-ink",
  pending: "bg-pending-bg border-pending-line border-dashed text-pending-ink",
  off: "bg-off-bg border-off-line text-off-ink",
};

export default async function RoomWeekPage({ params, searchParams }: PageProps<"/aule/[id]">) {
  const user = await requireUser();
  await expireStaleRequests();
  const { id } = await params;
  const query = await searchParams;
  const today = todayInRome();
  const requested = typeof query.settimana === "string" && isIsoDate(query.settimana) ? query.settimana : today;
  const days = schoolWeekOf(requested);

  const [week, slots] = await Promise.all([getRoomWeek(id, days), loadTimeSlots()]);
  if (!week) notFound();
  const { room, occupancy, closures } = week;
  const now = new Date();
  const weekSlots = slots.filter((s) => days.some((d) => isSlotActiveOn(s, d)));
  const thisWeek = schoolWeekOf(today)[0] === days[0];
  const weekHref = (date: string) => `/aule/${room.id}?settimana=${date}`;
  const canBookHere = room.active && room.bookable && canBookRoomWithPolicy(user.role, room.bookingPolicy);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={room.name}
        subtitle={
          <>
            {room.code} · {room.floor.building.name}, {room.floor.label.toLowerCase()} · {ROOM_TYPE_LABELS[room.type]}
            {room.capacity ? ` · ${room.capacity} posti` : ""}
            {room.requiresApproval ? " · richiede approvazione" : ""}
            {room.bookingPolicy === "STAFF_ONLY" ? " · riservata allo staff" : ""}
          </>
        }
      />

      <nav aria-label="Settimana" className="flex flex-wrap items-center gap-2">
        <Link href={weekHref(addDays(days[0], -7))} aria-label="Settimana precedente" className={buttonClass("secondary", "md", "w-11 !px-0")}>
          <ChevronLeftIcon size={18} />
        </Link>
        <p className="min-w-56 text-center font-semibold" aria-live="polite">
          Settimana dal {formatDateIt(days[0])} al {formatDateIt(days[4])}
        </p>
        <Link href={weekHref(addDays(days[0], 7))} aria-label="Settimana successiva" className={buttonClass("secondary", "md", "w-11 !px-0")}>
          <ChevronRightIcon size={18} />
        </Link>
        {!thisWeek ? (
          <Link href={weekHref(today)} className={buttonClass("secondary")}>
            Questa settimana
          </Link>
        ) : null}
      </nav>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] table-fixed border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
          <caption className="sr-only">
            Occupazione di {room.name} dal {formatDateIt(days[0])} al {formatDateIt(days[4])}
          </caption>
          <thead>
            <tr className="bg-subtle text-left text-[13px] text-ink-soft">
              <th scope="col" className="w-24 border-b border-line px-3 py-2.5 font-semibold">
                Ora
              </th>
              {days.map((day) => {
                const parts = dateParts(day);
                const closure = closureOn(closures, day);
                return (
                  <th key={day} scope="col" className={`border-b border-l border-line px-3 py-2.5 font-semibold ${day === today ? "text-brand-700" : ""}`}>
                    <span className="capitalize">{parts.weekday}</span> {parts.day} {parts.month}
                    {day === today ? <span className="ml-1 text-[11px] font-bold uppercase">oggi</span> : null}
                    {closure ? <span className="block text-[12px] font-normal text-muted">Chiuso: {closure.reason}</span> : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {weekSlots.map((slot) => (
              <tr key={slot.id} className="[&:last-child>*]:border-b-0">
                <th scope="row" className="border-b border-line-soft px-3 py-2 text-left align-top font-normal">
                  <span className="block font-semibold">{slot.label}</span>
                  <span className="text-[12px] text-muted">
                    {slot.startTime}–{slot.endTime}
                  </span>
                </th>
                {days.map((day) => {
                  if (!isSlotActiveOn(slot, day)) {
                    return (
                      <td key={day} className="border-b border-l border-line-soft px-2 py-2 text-muted">
                        <span aria-hidden>—</span>
                        <span className="sr-only">Ora non prevista</span>
                      </td>
                    );
                  }
                  const occupant = occupancy.get(`${day}|${slot.id}`) ?? null;
                  const closed = Boolean(closureOn(closures, day));
                  const state = roomState({ room, booking: occupant ? { kind: occupant.kind, status: occupant.status as "ACTIVE" | "PENDING" } : null, closed });
                  const future = slotStartInstant(day, slot.startTime) > now;
                  return (
                    <td key={day} className="border-b border-l border-line-soft p-1.5 align-top">
                      {occupant ? (
                        <div className={`flex h-full flex-col gap-0.5 rounded-md border px-2 py-1.5 ${CELL_TONES[state]}`}>
                          <span className="text-[12px] font-bold">
                            {occupant.kind === "LESSON" ? "Lezione" : state === "pending" ? "In attesa" : "Prenotata"}
                            {occupant.className ? ` · ${occupant.className}` : ""}
                          </span>
                          <span className="text-[12px]">{occupant.ownerName}</span>
                          {occupant.purpose ? <span className="text-[12px] opacity-80">{occupant.purpose}</span> : null}
                        </div>
                      ) : state === "free" && future && canBookHere ? (
                        <Link
                          href={`/prenota?${new URLSearchParams({ aula: room.id, data: day, ora: String(slot.order) })}`}
                          className="flex h-full min-h-11 items-center justify-center rounded-md border border-dashed border-free-line text-[13px] font-medium text-free-ink hover:bg-free-bg"
                        >
                          {room.requiresApproval ? "Richiedi" : "Prenota"}
                          <span className="sr-only">
                            {" "}
                            {slot.label} di {dateParts(day).weekday} {formatDateIt(day)}
                          </span>
                        </Link>
                      ) : (
                        <span className="flex min-h-11 items-center px-1">
                          <StatusBadge state={state} label={state === "free" ? "Libera" : undefined} />
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[13px] text-muted">
        <Link href={`/disponibilita?vista=mappa&aula=${room.id}`} className="text-brand-700 underline">
          Vedi l&apos;aula sulla mappa
        </Link>
      </p>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { isStaffOrAdmin } from "@/lib/auth/permissions";
import { addDays, formatLongDateIt, slotStartInstant, slotsForDate, capitalize } from "@/lib/booking/calendar";
import { validateSingleBooking } from "@/lib/booking/rules";
import { isIsoDate, todayInRome } from "@/lib/dates";
import { loadClosureOn, loadSettings, loadTimeSlots } from "@/lib/server/calendar-data";
import {
  getActiveClasses,
  getActiveTeachers,
  getRoomForBooking,
  getRoomOccupancy,
} from "@/lib/server/booking-queries";
import { ChevronLeftIcon } from "@/components/icons";
import { Card, PageHeader } from "@/components/ui";
import { BookingForm, type SlotOption } from "./booking-form";

export const metadata: Metadata = { title: "Prenota" };

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function BookPage({ searchParams }: PageProps<"/prenota">) {
  const user = await requireUser();
  const params = await searchParams;
  const roomId = first(params.aula);
  if (!roomId) notFound();

  const today = todayInRome();
  const rawDate = first(params.data);
  const date = rawDate && isIsoDate(rawDate) ? rawDate : today;
  const preselectedOrder = Number(first(params.ora)) || null;

  const room = await getRoomForBooking(roomId);
  if (!room || !room.active) notFound();

  const [settings, allSlots, closure, occupancy, classes, owners] = await Promise.all([
    loadSettings(),
    loadTimeSlots(),
    loadClosureOn(date),
    getRoomOccupancy(room.id, date),
    getActiveClasses(),
    isStaffOrAdmin(user.role) ? getActiveTeachers() : Promise.resolve(null),
  ]);
  const daySlots = slotsForDate(allSlots, date);
  const now = new Date();

  // Problemi che riguardano la data o l'aula, indipendenti dalle ore scelte.
  const dayProblems = validateSingleBooking({
    now,
    date,
    selectedSlots: [],
    daySlots,
    room,
    actorRole: user.role,
    settings,
    closure,
  }).filter((v) => v.code !== "NO_SLOTS");
  const disabledReason =
    dayProblems.map((v) => v.message).join(" ") || (daySlots.length === 0 ? "Nessuna lezione prevista in questo giorno." : null);

  const slots: SlotOption[] = daySlots.map((slot) => {
    const occupant = occupancy.get(slot.id);
    let unavailable: string | null = null;
    if (occupant) {
      unavailable = occupant.kind === "LESSON" ? "Lezione" : occupant.status === "PENDING" ? "In attesa" : "Occupata";
    } else if (date === today && slotStartInstant(date, slot.startTime) <= now) {
      unavailable = "Iniziata";
    }
    return { id: slot.id, order: slot.order, label: slot.label, startTime: slot.startTime, unavailable };
  });

  const backHref = `/disponibilita?${new URLSearchParams({
    data: date,
    ...(preselectedOrder ? { ora: String(preselectedOrder) } : {}),
  })}`;
  const maxDate = [addDays(today, settings.singleBookingWindowDays), settings.schoolYearEnd].sort()[0];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5">
      <Link href={backHref} className="inline-flex items-center gap-1 self-start text-sm text-brand-700 underline-offset-2 hover:underline">
        <ChevronLeftIcon size={16} /> Torna alla disponibilità
      </Link>

      <PageHeader
        title={`Prenota ${room.name}`}
        subtitle={capitalize(formatLongDateIt(date))}
      />

      <Card className="flex flex-col gap-1 p-4 text-sm">
        <p>
          <strong>{room.code}</strong> · {room.floor.building.name}, {room.floor.label.toLowerCase()}
          {room.capacity ? ` · ${room.capacity} posti` : ""}
        </p>
        {room.equipment.length ? <p className="text-ink-soft">{room.equipment.join(", ")}</p> : null}
        {room.notes ? <p className="text-ink-soft">{room.notes}</p> : null}
      </Card>

      <Card className="p-5">
        <BookingForm
          key={date}
          roomId={room.id}
          date={date}
          minDate={today}
          maxDate={maxDate}
          slots={slots}
          preselectedOrder={preselectedOrder}
          classes={classes}
          owners={owners}
          currentUserId={user.id}
          requiresApproval={room.requiresApproval && !isStaffOrAdmin(user.role)}
          disabledReason={disabledReason}
          lastLessonDay={settings.lastLessonDay >= date ? settings.lastLessonDay : settings.schoolYearEnd}
          schoolYearEnd={settings.schoolYearEnd}
        />
      </Card>
    </div>
  );
}

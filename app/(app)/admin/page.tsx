import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatDateIt, todayInRome } from "@/lib/dates";
import { PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Amministrazione" };

export default async function AdminPage() {
  await requireRole("ADMIN");
  const today = todayInRome();
  const [users, firstLogin, rooms, unplaced, slots, nextClosure, classes, futureBookings] = await Promise.all([
    prisma.user.count({ where: { active: true } }),
    prisma.user.count({ where: { active: true, mustChangePassword: true } }),
    prisma.room.count({ where: { active: true } }),
    prisma.room.count({ where: { active: true, mapX: null } }),
    prisma.timeSlot.count({ where: { OR: [{ validUntil: null }, { validUntil: { gte: today } }] } }),
    prisma.closureDay.findFirst({ where: { endDate: { gte: today } }, orderBy: { startDate: "asc" } }),
    prisma.schoolClass.count({ where: { active: true } }),
    prisma.booking.count({ where: { kind: "BOOKING", status: { in: ["ACTIVE", "PENDING"] }, date: { gte: today } } }),
  ]);

  const cards = [
    {
      href: "/admin/utenti",
      title: "Utenti",
      value: users,
      text: firstLogin ? `${firstLogin} devono ancora fare il primo accesso` : "Docenti, staff e amministratori",
    },
    { href: "/admin/aule", title: "Aule", value: rooms, text: unplaced ? `${unplaced} non ancora sulla mappa` : "Tutte posizionate sulla mappa" },
    { href: "/admin/edifici", title: "Edifici e discipline", value: null, text: "Edifici, piani e colori delle discipline" },
    { href: "/admin/mappa", title: "Mappa", value: null, text: "Posizione delle aule su ogni piano" },
    {
      href: "/admin/calendario",
      title: "Calendario",
      value: slots,
      text: nextClosure
        ? `Fasce orarie attive. Prossima chiusura: ${nextClosure.reason} (${formatDateIt(nextClosure.startDate)})`
        : "Fasce orarie attive; anno scolastico, chiusure, limiti",
    },
    { href: "/admin/prenotazioni", title: "Prenotazioni", value: futureBookings, text: "Ore prenotate da oggi in poi" },
    { href: "/orario/classi", title: "Classi", value: classes, text: "Classi attive (gestite in Orario lezioni)" },
    { href: "/admin/registro", title: "Registro attività", value: null, text: "Chi ha fatto cosa e quando" },
  ];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Amministrazione" subtitle="Configurazione dell'applicazione: utenti, aule, calendario e controllo delle attività." />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <li key={c.href}>
            <Link
              href={c.href}
              className="flex h-full flex-col gap-1 rounded-lg border border-line bg-white p-4 hover:border-brand-700 hover:bg-brand-50"
            >
              <span className="text-[13px] font-semibold text-muted">{c.title}</span>
              {c.value !== null ? <span className="text-[28px] leading-tight font-bold">{c.value}</span> : null}
              <span className="text-sm text-ink-soft">{c.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

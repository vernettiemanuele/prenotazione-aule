import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { slotStartInstant } from "@/lib/booking/calendar";
import { formatDateIt, isIsoDate, todayInRome } from "@/lib/dates";
import type { Prisma } from "@/lib/generated/prisma/client";
import { expireStaleRequests } from "@/lib/server/approval-service";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { AdminCancelForm } from "./cancel-form";

export const metadata: Metadata = { title: "Tutte le prenotazioni" };

const PAGE_SIZE = 100;
const STATUS_LABELS = { ACTIVE: "Attiva", PENDING: "In attesa", REJECTED: "Rifiutata", CANCELLED: "Annullata" } as const;
const SELECT = "h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink";
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function AllBookingsPage({ searchParams }: PageProps<"/admin/prenotazioni">) {
  await requireRole("ADMIN");
  await expireStaleRequests();
  const params = await searchParams;
  const roomId = one(params.aula);
  const ownerId = one(params.docente);
  // Senza date indicate si parte da oggi: di solito interessano le prenotazioni in arrivo.
  const from = isIsoDate(one(params.dal)) ? one(params.dal) : params.dal === undefined && params.al === undefined ? todayInRome() : "";
  const to = isIsoDate(one(params.al)) ? one(params.al) : "";
  const status = one(params.stato) in STATUS_LABELS ? (one(params.stato) as keyof typeof STATUS_LABELS) : undefined;
  const lessons = one(params.tipo) === "lezioni";
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);

  const where: Prisma.BookingWhereInput = {
    kind: lessons ? "LESSON" : "BOOKING",
    ...(roomId ? { roomId } : {}),
    ...(ownerId ? { OR: [{ ownerId }, { series: { coTeachers: { some: { id: ownerId } } } }] } : {}),
    ...(status ? { status } : {}),
    ...(from || to ? { date: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
  };

  const [rooms, users, total, rows] = await Promise.all([
    prisma.room.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    prisma.user.findMany({ orderBy: { displayName: "asc" }, select: { id: true, displayName: true } }),
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: {
        room: { select: { code: true } },
        timeSlot: { select: { label: true, order: true, startTime: true } },
        owner: { select: { displayName: true } },
        createdBy: { select: { displayName: true } },
        schoolClass: { select: { name: true } },
      },
      orderBy: [{ date: from || !to ? "asc" : "desc" }, { timeSlot: { order: "asc" } }, { room: { code: "asc" } }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  const now = new Date();
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ aula: roomId, docente: ownerId, dal: from, al: to, stato: status ?? "", tipo: lessons ? "lezioni" : "" })) {
      if (v) q.set(k, v);
    }
    if (p > 1) q.set("pagina", String(p));
    return `/admin/prenotazioni${q.size ? `?${q}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Tutte le prenotazioni" subtitle="Ricerca per aula, docente, periodo e stato; senza date si parte da oggi. Le lezioni dell'orario si vedono scegliendo «Lezioni dell'orario»." />
      <Card className="p-4">
        <AutoSubmitForm action="/admin/prenotazioni" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Tipo
            <select name="tipo" defaultValue={lessons ? "lezioni" : ""} className={SELECT}>
              <option value="">Prenotazioni</option>
              <option value="lezioni">Lezioni dell&apos;orario</option>
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Aula
            <select name="aula" defaultValue={roomId} className={`${SELECT} max-w-56`}>
              <option value="">Tutte</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Docente
            <select name="docente" defaultValue={ownerId} className={`${SELECT} max-w-56`}>
              <option value="">Tutti</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Dal
            <input type="date" name="dal" defaultValue={from} className={SELECT} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Al
            <input type="date" name="al" defaultValue={to} className={SELECT} />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Stato
            <select name="stato" defaultValue={status ?? ""} className={SELECT}>
              <option value="">Tutti</option>
              {Object.entries(STATUS_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={buttonClass("secondary")}>
            Cerca
          </button>
        </AutoSubmitForm>
      </Card>

      <p className="text-sm text-ink-soft">
        {total === 1 ? "1 risultato" : `${total} risultati`}
        {pages > 1 ? ` · pagina ${page} di ${pages}` : ""}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
          <caption className="sr-only">Prenotazioni trovate</caption>
          <thead>
            <tr className="bg-subtle text-left text-[13px] text-ink-soft">
              {["Data", "Ora", "Aula", "Docente", "Classe e motivo", "Stato", ""].map((h, i) => (
                <th key={i} scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">
                  {h || <span className="sr-only">Azioni</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => {
              const future = slotStartInstant(b.date, b.timeSlot.startTime) > now;
              const occupying = b.status === "ACTIVE" || b.status === "PENDING";
              const reason = b.status === "CANCELLED" ? b.cancellationReason : b.status === "REJECTED" ? b.rejectionReason : null;
              return (
                <tr key={b.id} className="align-top [&:last-child>*]:border-b-0">
                  <td className="border-b border-line-soft px-3.5 py-2.5 tabular-nums">{formatDateIt(b.date)}</td>
                  <td className="border-b border-line-soft px-3.5 py-2.5">{b.timeSlot.label}</td>
                  <td className="border-b border-line-soft px-3.5 py-2.5 font-semibold">{b.room.code}</td>
                  <td className="border-b border-line-soft px-3.5 py-2.5">
                    {b.owner.displayName}
                    {b.createdBy.displayName !== b.owner.displayName ? (
                      <span className="block text-[13px] text-muted">inserita da {b.createdBy.displayName}</span>
                    ) : null}
                  </td>
                  <td className="border-b border-line-soft px-3.5 py-2.5 text-ink-soft">
                    {[b.schoolClass?.name ?? b.classNote, b.purpose].filter(Boolean).join(" — ") || "—"}
                    {b.seriesId ? <span className="block text-[13px] text-muted">{b.kind === "LESSON" ? "orario settimanale" : "ricorrente"}</span> : null}
                  </td>
                  <td className="border-b border-line-soft px-3.5 py-2.5">
                    {STATUS_LABELS[b.status]}
                    {reason ? <span className="block text-[13px] text-muted">{reason}</span> : null}
                  </td>
                  <td className="border-b border-line-soft px-3.5 py-2.5">
                    {occupying && future ? (
                      <AdminCancelForm id={b.id} label={`${b.room.code}, ${formatDateIt(b.date)}, ${b.timeSlot.label}`} />
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 ? (
        <nav aria-label="Pagine dei risultati" className="flex gap-3 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="text-brand-700 underline">
              ← Precedenti
            </Link>
          ) : null}
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="text-brand-700 underline">
              Successive →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

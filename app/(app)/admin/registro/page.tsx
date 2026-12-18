import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { AUDIT_ACTION_LABELS, type AuditAction } from "@/lib/audit";
import { formatDateTimeIt, isIsoDate } from "@/lib/dates";
import { addDays, slotStartInstant } from "@/lib/booking/calendar";
import type { Prisma } from "@/lib/generated/prisma/client";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { Card, PageHeader, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Registro attività" };

const PAGE_SIZE = 50;
const SELECT = "h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink";
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

export default async function AuditLogPage({ searchParams }: PageProps<"/admin/registro">) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const action = one(params.azione) in AUDIT_ACTION_LABELS ? (one(params.azione) as AuditAction) : undefined;
  const userId = one(params.utente);
  const day = isIsoDate(one(params.giorno)) ? one(params.giorno) : "";
  const page = Math.max(1, Number.parseInt(one(params.pagina), 10) || 1);

  // Giorno di Roma → intervallo di istanti (mezzanotte–mezzanotte, ora legale compresa).
  const range = day ? { gte: slotStartInstant(day, "00:00"), lt: slotStartInstant(addDays(day, 1), "00:00") } : null;
  const where: Prisma.AuditLogWhereInput = {
    ...(action ? { action } : {}),
    ...(userId ? { userId } : {}),
    ...(range ? { createdAt: { gte: range.gte, lt: range.lt } } : {}),
  };
  const [users, total, entries] = await Promise.all([
    prisma.user.findMany({ where: { auditLogs: { some: {} } }, orderBy: { displayName: "asc" }, select: { id: true, displayName: true } }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { displayName: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const pageHref = (p: number) => {
    const q = new URLSearchParams();
    if (action) q.set("azione", action);
    if (userId) q.set("utente", userId);
    if (day) q.set("giorno", day);
    if (p > 1) q.set("pagina", String(p));
    return `/admin/registro${q.size ? `?${q}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Registro attività" subtitle="Chi ha fatto cosa e quando: prenotazioni, annullamenti, approvazioni, modifiche di configurazione, accessi non riusciti." />
      <Card className="p-4">
        <AutoSubmitForm action="/admin/registro" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Azione
            <select name="azione" defaultValue={action ?? ""} className={SELECT}>
              <option value="">Tutte</option>
              {Object.entries(AUDIT_ACTION_LABELS)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Utente
            <select name="utente" defaultValue={userId} className={`${SELECT} max-w-56`}>
              <option value="">Tutti</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Giorno
            <input type="date" name="giorno" defaultValue={day} className={SELECT} />
          </label>
          <button type="submit" className={buttonClass("secondary")}>
            Cerca
          </button>
        </AutoSubmitForm>
      </Card>

      <p className="text-sm text-ink-soft">
        {total === 1 ? "1 voce" : `${total} voci`}
        {pages > 1 ? ` · pagina ${page} di ${pages}` : ""}
      </p>
      <ol className="flex flex-col divide-y divide-line-soft rounded-lg border border-line bg-white">
        {entries.map((e) => {
          const details = e.details && typeof e.details === "object" ? e.details : null;
          const reason = details && "reason" in details && typeof details.reason === "string" ? details.reason : null;
          return (
            <li key={e.id} className="flex flex-col gap-1 px-4 py-3 text-sm sm:flex-row sm:items-start sm:gap-4">
              <time dateTime={e.createdAt.toISOString()} className="shrink-0 tabular-nums text-ink-soft sm:w-36">
                {formatDateTimeIt(e.createdAt)}
              </time>
              <div className="min-w-0 flex-1">
                <p>
                  <strong>{AUDIT_ACTION_LABELS[e.action as AuditAction] ?? e.action}</strong>
                  <span className="text-ink-soft"> — {e.user?.displayName ?? "sistema / utente sconosciuto"}</span>
                </p>
                {reason ? <p className="text-ink-soft">Motivo: {reason}</p> : null}
                {details ? (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-[13px] text-brand-700">Dettagli</summary>
                    <pre className="mt-1 max-h-64 overflow-auto rounded bg-subtle p-2 text-[12px] whitespace-pre-wrap">{JSON.stringify(details, null, 2)}</pre>
                  </details>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {pages > 1 ? (
        <nav aria-label="Pagine del registro" className="flex gap-3 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="text-brand-700 underline">
              ← Più recenti
            </Link>
          ) : null}
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="text-brand-700 underline">
              Meno recenti →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}

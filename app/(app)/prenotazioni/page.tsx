import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { dateParts, formatLongDateIt, capitalize } from "@/lib/booking/calendar";
import { formatSlotRange, formatTimeRange } from "@/lib/booking/grouping";
import { weeklyLabel } from "@/lib/booking/series";
import { formatDateIt } from "@/lib/dates";
import { WEEKLY_LIMIT_MESSAGE } from "@/lib/booking/limits";
import { getMyBookings, getMySeries } from "@/lib/server/booking-queries";
import { expireStaleRequests } from "@/lib/server/approval-service";
import { RepeatIcon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { Alert, ButtonLink, Card, PageHeader } from "@/components/ui";
import { CancelButton } from "./cancel-button";

export const metadata: Metadata = { title: "Le mie prenotazioni" };

function outcomeMessage(params: Record<string, string | string[] | undefined>) {
  const n = Number(params.n) || 0;
  const c = Number(params.c) || 0;
  const skipped = c ? ` (${c === 1 ? "1 data in conflitto saltata" : `${c} date in conflitto saltate`})` : "";
  const dates = n === 1 ? "1 data" : `${n} date`;
  const limit = params.limite ? `${WEEKLY_LIMIT_MESSAGE} ` : "";
  switch (params.esito) {
    case "creata":
      return { kind: "success" as const, text: "Prenotazione confermata." };
    case "richiesta":
      return { kind: "info" as const, text: `${limit}Richiesta inviata: la prenotazione resta in attesa di approvazione.` };
    case "serie":
      return { kind: "success" as const, text: `Prenotazione ricorrente confermata: ${dates}${skipped}.` };
    case "serie-richiesta":
      return { kind: "info" as const, text: `${limit}Richiesta ricorrente inviata per ${dates}${skipped}: resta in attesa di approvazione.` };
    case "annullata":
      return { kind: "success" as const, text: "Annullamento eseguito." };
    default:
      return null;
  }
}

type Group = Awaited<ReturnType<typeof getMyBookings>>[number];
type Series = Awaited<ReturnType<typeof getMySeries>>[number];

function statusOf(group: Group) {
  const status = group.first.status;
  if (status === "PENDING") return { badge: <StatusBadge state="pending" />, text: null };
  if (status === "CANCELLED") {
    const by = group.first.cancelledBy;
    const byOther = by && by.id !== group.first.ownerId;
    return {
      badge: <StatusBadge state="off" label="Annullata" />,
      text: byOther
        ? `Annullata da ${by.displayName}${group.first.cancellationReason ? `: ${group.first.cancellationReason}` : ""}`
        : null,
    };
  }
  if (status === "REJECTED") {
    return {
      badge: <StatusBadge state="off" label="Rifiutata" />,
      text: group.first.rejectionReason ? `Motivo: ${group.first.rejectionReason}` : null,
    };
  }
  return { badge: <StatusBadge state="free" label="Confermata" />, text: null };
}

function DateBox({ date }: { date: string }) {
  const parts = dateParts(date);
  return (
    <div
      aria-hidden
      className="flex w-14 flex-none flex-col items-center rounded-md border border-line bg-subtle py-1.5 leading-tight"
    >
      <span className="text-[11px] uppercase text-muted">{parts.weekday}</span>
      <span className="text-xl font-bold">{parts.day}</span>
      <span className="text-[11px] uppercase text-muted">{parts.month}</span>
    </div>
  );
}

function SingleCard({ group, view, userId }: { group: Group; view: "active" | "history"; userId: string }) {
  const range = formatSlotRange(group.first.timeSlot, group.last.timeSlot);
  const room = group.first.room;
  const className = group.first.schoolClass?.name ?? group.first.classNote;
  const status = statusOf(group);
  const description = `${room.name}, ${formatDateIt(group.date)}, ${range}`;
  return (
    <Card className="flex flex-wrap items-center gap-4 p-4">
      <DateBox date={group.date} />
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">
          {room.name} <span className="font-normal text-muted">· {room.code}</span>
        </h2>
        <p className="text-sm text-ink-soft">
          <span className="sr-only">{formatLongDateIt(group.date)}, </span>
          {range}, {formatTimeRange(group.first.timeSlot, group.last.timeSlot)} · {room.floor.building.name},{" "}
          {room.floor.label.toLowerCase()}
        </p>
        <p className="text-sm text-ink-soft">
          {[className, group.first.purpose].filter(Boolean).join(" — ")}
          {group.first.createdBy.id !== userId ? ` · inserita da ${group.first.createdBy.displayName}` : ""}
          {group.first.seriesId ? " · parte di una serie" : ""}
        </p>
        {status.text ? <p className="mt-1 text-[13px] text-muted">{status.text}</p> : null}
      </div>
      <div className="flex flex-col items-end gap-2">
        {status.badge}
        {view === "active" && group.cancellable ? (
          <CancelButton fields={{ key: group.key }} accessibleLabel={`Annulla ${description}`} question={`Annullare ${description}?`} />
        ) : null}
      </div>
    </Card>
  );
}

function SeriesCard({ series, userId }: { series: Series; userId: string }) {
  const first = series.timeSlots[0];
  const last = series.timeSlots[series.timeSlots.length - 1];
  const range = formatSlotRange(first, last);
  const className = series.schoolClass?.name ?? series.classNote;
  const label = `${series.room.name}, ${weeklyLabel(series.weekday)}, ${range}`;
  const count = series.occurrences.length;
  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-4">
        <div
          aria-hidden
          className="flex size-14 flex-none items-center justify-center rounded-md border border-brand-100 bg-brand-50 text-brand-700"
        >
          <RepeatIcon size={24} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">
            {series.room.name} <span className="font-normal text-muted">· {series.room.code}</span>
          </h2>
          <p className="text-sm text-ink-soft">
            {capitalize(weeklyLabel(series.weekday))}, {range},{" "}
            {formatTimeRange(first, last)} · fino al {formatDateIt(series.endDate)}
          </p>
          <p className="text-sm text-ink-soft">
            {[className, series.purpose].filter(Boolean).join(" — ")}
            {series.createdBy.id !== userId ? ` · inserita da ${series.createdBy.displayName}` : ""}
          </p>
          <p className="mt-1 text-[13px] text-muted">
            Prossima: {formatDateIt(series.nextDate!)} · {count === 1 ? "ancora 1 data" : `ancora ${count} date`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          {series.status === "PENDING" ? <StatusBadge state="pending" /> : <StatusBadge state="free" label="Confermata" />}
          <CancelButton
            fields={{ seriesId: series.id, mode: "all" }}
            label="Annulla la serie"
            accessibleLabel={`Annulla tutta la serie: ${label}`}
            question="Annullare tutte le date future della serie?"
          />
        </div>
      </div>
      <details className="group rounded-md border border-line-soft">
        <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-brand-700">
          Mostra le date ({count})
        </summary>
        <ul className="divide-y divide-line-soft border-t border-line-soft">
          {series.occurrences.map((o) => (
            <li key={o.key} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 text-sm">
              <span>
                {capitalize(formatLongDateIt(o.date))}
                {o.pending ? <span className="ml-2 text-[13px] text-pending-ink">(in attesa)</span> : null}
              </span>
              {o.cancellable ? (
                <span className="flex flex-wrap items-start gap-4">
                  <CancelButton
                    variant="ghost"
                    fields={{ seriesId: series.id, mode: "one", date: o.date }}
                    label="Annulla questa"
                    accessibleLabel={`Annulla solo ${formatDateIt(o.date)}`}
                    question={`Annullare solo il ${formatDateIt(o.date)}?`}
                  />
                  <CancelButton
                    variant="ghost"
                    fields={{ seriesId: series.id, mode: "following", date: o.date }}
                    label="Da qui in poi"
                    accessibleLabel={`Annulla dal ${formatDateIt(o.date)} in poi`}
                    question={`Annullare dal ${formatDateIt(o.date)} in poi? La serie terminerà il giorno prima.`}
                  />
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </details>
    </Card>
  );
}

export default async function MyBookingsPage({ searchParams }: PageProps<"/prenotazioni">) {
  const user = await requireUser();
  await expireStaleRequests();
  const params = await searchParams;
  const view = params.vista === "storico" ? "history" : "active";
  const type = params.tipo === "singole" || params.tipo === "ricorrenti" ? params.tipo : "tutte";
  const [groups, seriesList] = await Promise.all([
    type === "ricorrenti" && view === "active" ? Promise.resolve([]) : getMyBookings(user.id, view),
    view === "active" && type !== "singole" ? getMySeries(user.id) : Promise.resolve([]),
  ]);
  const outcome = outcomeMessage(params);

  type Entry = { date: string; key: string; node: React.ReactNode };
  const entries: Entry[] = [
    ...groups.map((g) => ({ date: g.date, key: g.key, node: <SingleCard group={g} view={view} userId={user.id} /> })),
    ...seriesList.map((s) => ({ date: s.nextDate!, key: s.id, node: <SeriesCard series={s} userId={user.id} /> })),
  ];
  if (view === "active") entries.sort((a, b) => a.date.localeCompare(b.date));

  const tab = (key: "active" | "history", label: string, href: string) => (
    <Link
      href={href}
      aria-current={view === key ? "page" : undefined}
      className={`-mb-px border-b-[3px] px-3.5 py-2.5 text-[15px] ${
        view === key ? "border-brand-700 font-semibold text-brand-800" : "border-transparent text-ink-soft hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
  const filter = (key: typeof type, label: string) => (
    <Link
      href={key === "tutte" ? "/prenotazioni" : `/prenotazioni?tipo=${key}`}
      aria-current={type === key ? "true" : undefined}
      className={`rounded-full border px-3 py-1 text-sm ${
        type === key ? "border-brand-700 bg-brand-700 text-white" : "border-control bg-white text-ink hover:bg-subtle"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="flex flex-col gap-5">
      {outcome ? <Alert kind={outcome.kind}>{outcome.text}</Alert> : null}
      <PageHeader title="Le mie prenotazioni" actions={<ButtonLink href="/disponibilita">Nuova prenotazione</ButtonLink>} />

      <nav aria-label="Elenco prenotazioni" className="flex border-b border-line">
        {tab("active", "Attive e future", "/prenotazioni")}
        {tab("history", "Storico", "/prenotazioni?vista=storico")}
      </nav>

      {view === "active" ? (
        <nav aria-label="Tipo di prenotazione" className="flex flex-wrap gap-2">
          {filter("tutte", "Tutte")}
          {filter("singole", "Singole")}
          {filter("ricorrenti", "Ricorrenti")}
        </nav>
      ) : null}

      {entries.length === 0 ? (
        <Card className="flex flex-col items-start gap-3 p-6">
          <p className="text-ink-soft">
            {view === "active" ? "Non hai prenotazioni in programma." : "Nessuna prenotazione passata o annullata."}
          </p>
          {view === "active" ? (
            <ButtonLink href="/disponibilita" variant="secondary">
              Cerca un&apos;aula libera
            </ButtonLink>
          ) : null}
        </Card>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {entries.map((e) => (
            <li key={e.key}>{e.node}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

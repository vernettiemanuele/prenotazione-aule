import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { dateParts, formatLongDateIt } from "@/lib/booking/calendar";
import { formatSlotRange, formatTimeRange } from "@/lib/booking/grouping";
import { formatDateIt } from "@/lib/dates";
import { getMyBookings } from "@/lib/server/booking-queries";
import { StatusBadge } from "@/components/status-badge";
import { Alert, ButtonLink, Card, PageHeader } from "@/components/ui";
import { CancelButton } from "./cancel-button";

export const metadata: Metadata = { title: "Le mie prenotazioni" };

const OUTCOMES: Record<string, { kind: "success" | "info"; text: string }> = {
  creata: { kind: "success", text: "Prenotazione confermata." },
  richiesta: { kind: "info", text: "Richiesta inviata: la prenotazione resta in attesa di approvazione." },
  annullata: { kind: "success", text: "Prenotazione annullata." },
};

type Group = Awaited<ReturnType<typeof getMyBookings>>[number];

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

export default async function MyBookingsPage({ searchParams }: PageProps<"/prenotazioni">) {
  const user = await requireUser();
  const params = await searchParams;
  const view = params.vista === "storico" ? "history" : "active";
  const groups = await getMyBookings(user.id, view);
  const outcome = typeof params.esito === "string" ? OUTCOMES[params.esito] : undefined;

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

  return (
    <div className="flex flex-col gap-5">
      {outcome ? <Alert kind={outcome.kind}>{outcome.text}</Alert> : null}
      <PageHeader title="Le mie prenotazioni" actions={<ButtonLink href="/disponibilita">Nuova prenotazione</ButtonLink>} />

      <nav aria-label="Elenco prenotazioni" className="flex border-b border-line">
        {tab("active", "Attive e future", "/prenotazioni")}
        {tab("history", "Storico", "/prenotazioni?vista=storico")}
      </nav>

      {groups.length === 0 ? (
        <Card className="flex flex-col items-start gap-3 p-6">
          <p className="text-ink-soft">
            {view === "active" ? "Non hai prenotazioni in programma." : "Nessuna prenotazione passata o annullata."}
          </p>
          {view === "active" ? <ButtonLink href="/disponibilita" variant="secondary">Cerca un&apos;aula libera</ButtonLink> : null}
        </Card>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {groups.map((group) => {
            const parts = dateParts(group.date);
            const range = formatSlotRange(group.first.timeSlot, group.last.timeSlot);
            const room = group.first.room;
            const className = group.first.schoolClass?.name ?? group.first.classNote;
            const status = statusOf(group);
            const createdByOther = group.first.createdBy.id !== user.id;
            return (
              <li key={group.key}>
                <Card className="flex flex-wrap items-center gap-4 p-4">
                  <div
                    aria-hidden
                    className="flex w-14 flex-none flex-col items-center rounded-md border border-line bg-subtle py-1.5 leading-tight"
                  >
                    <span className="text-[11px] uppercase text-muted">{parts.weekday}</span>
                    <span className="text-xl font-bold">{parts.day}</span>
                    <span className="text-[11px] uppercase text-muted">{parts.month}</span>
                  </div>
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
                      {createdByOther ? ` · inserita da ${group.first.createdBy.displayName}` : ""}
                    </p>
                    {status.text ? <p className="mt-1 text-[13px] text-muted">{status.text}</p> : null}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {status.badge}
                    {view === "active" && group.cancellable ? (
                      <CancelButton
                        bookingKey={group.key}
                        description={`${room.name}, ${formatDateIt(group.date)}, ${range}`}
                      />
                    ) : null}
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

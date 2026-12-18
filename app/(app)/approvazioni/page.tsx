import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { capitalize, formatLongDateIt } from "@/lib/booking/calendar";
import { formatSlotRange, formatTimeRange } from "@/lib/booking/grouping";
import { weeklyLabel } from "@/lib/booking/series";
import { formatDateIt, formatDateTimeIt } from "@/lib/dates";
import { getPendingRequests, type PendingRequest } from "@/lib/server/approval-service";
import { RepeatIcon, ClockIcon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { Alert, Card, PageHeader } from "@/components/ui";
import { DecisionButtons } from "./decision-buttons";

export const metadata: Metadata = { title: "Approvazioni" };

const REASONS: Record<PendingRequest["reason"], string> = {
  APPROVAL: "Aula con approvazione",
  WEEKLY_LIMIT: "Limite settimanale superato",
};

function RequestCard({ request }: { request: PendingRequest }) {
  const first = request.slots[0];
  const last = request.slots[request.slots.length - 1];
  const range = formatSlotRange(first, last);
  const when = request.isSeries && request.series
    ? `${capitalize(weeklyLabel(request.series.weekday))}, ${range}`
    : `${capitalize(formatLongDateIt(request.dates[0]))}, ${range}`;
  const description = `${request.room.name}, ${when}, ${request.owner.displayName}`;
  const count = request.dates.length;

  return (
    <Card className="flex flex-wrap items-start gap-4 p-4">
      <div
        aria-hidden
        className="flex size-12 flex-none items-center justify-center rounded-md border border-pending-line bg-pending-bg text-pending-ink"
      >
        {request.isSeries ? <RepeatIcon size={22} /> : <ClockIcon size={22} />}
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold">
          {request.room.name} <span className="font-normal text-muted">· {request.room.code}</span>
        </h2>
        <p className="text-sm text-ink-soft">
          {when}, {formatTimeRange(first, last)}
        </p>
        {request.isSeries ? (
          <p className="text-sm text-ink-soft">
            {count === 1 ? "1 data in attesa" : `${count} date in attesa`}: dal {formatDateIt(request.dates[0])} al{" "}
            {formatDateIt(request.dates[count - 1])}
          </p>
        ) : null}
        <p className="mt-1 text-sm">
          <span className="font-semibold">{request.owner.displayName}</span>
          {[request.className, request.purpose].filter(Boolean).map((t) => ` — ${t}`).join("")}
        </p>
        <p className="mt-1 text-[13px] text-muted">
          Richiesta del {formatDateTimeIt(request.createdAt)}
          {request.createdBy.id !== request.owner.id ? ` · inserita da ${request.createdBy.displayName}` : ""}
        </p>
        <div className="mt-2">
          <StatusBadge state="pending" label={REASONS[request.reason]} />
        </div>
      </div>
      <DecisionButtons requestKey={request.key} description={description} />
    </Card>
  );
}

export default async function ApprovalsPage({ searchParams }: PageProps<"/approvazioni">) {
  await requireRole("STAFF");
  const params = await searchParams;
  const requests = await getPendingRequests();
  const outcome =
    params.esito === "approvata" ? "Richiesta approvata." : params.esito === "rifiutata" ? "Richiesta rifiutata." : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Richieste in attesa"
        subtitle="Prenotazioni su aule con approvazione o oltre il limite settimanale. Una richiesta non decisa entro l'inizio dell'ora scade da sola."
      />
      {outcome ? <Alert kind="success">{outcome}</Alert> : null}
      {requests.length === 0 ? (
        <Card className="p-6 text-center text-ink-soft">Nessuna richiesta in attesa.</Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {requests.map((r) => (
            <li key={r.key}>
              <RequestCard request={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

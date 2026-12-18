import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import {
  adjacentSchoolDay,
  closureOn,
  currentOrNextSlot,
  formatLongDateIt,
  slotsForDate,
  capitalize,
} from "@/lib/booking/calendar";
import { todayInRome } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { loadTimeSlots } from "@/lib/server/calendar-data";
import { expireStaleRequests } from "@/lib/server/approval-service";
import { getAvailability, getBuildings, type AvailabilityRow } from "@/lib/server/booking-queries";
import { matchesFilters } from "@/lib/server/booking-filters";
import { availabilityHref, occupantText, type Params } from "./shared";
import { MapView } from "./map-view";
import { availabilityParamsSchema, ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { Alert, ButtonLink, Card, PageHeader, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Disponibilità" };

const href = availabilityHref;

function StateCell({ row }: { row: AvailabilityRow }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <StatusBadge state={row.state} />
      {row.occupant ? <span className="text-[13px] text-ink-soft">{occupantText(row.occupant)}</span> : null}
      {row.state === "off" && !row.occupant && row.notes ? (
        <span className="text-[13px] text-ink-soft">{row.notes}</span>
      ) : null}
    </div>
  );
}

function BookAction({ row, bookHref }: { row: AvailabilityRow; bookHref: string }) {
  if (row.canBook) {
    return (
      <ButtonLink href={bookHref} size="sm" aria-label={`${row.requiresApproval ? "Richiedi" : "Prenota"} ${row.name}`}>
        {row.requiresApproval ? "Richiedi" : "Prenota"}
      </ButtonLink>
    );
  }
  if (row.state === "free" && row.reserved) return <span className="text-[13px] text-muted">Riservata allo staff</span>;
  return null;
}

export default async function AvailabilityPage({ searchParams }: PageProps<"/disponibilita">) {
  const user = await requireUser();
  await expireStaleRequests();
  const raw = await searchParams;
  const parsed = availabilityParamsSchema.parse({
    data: raw.data,
    ora: raw.ora,
    edificio: raw.edificio,
    tipo: raw.tipo,
    capienza: raw.capienza,
    libere: raw.libere,
    vista: raw.vista,
    piano: raw.piano,
    aula: raw.aula,
    livello: raw.livello,
  });
  const mapView = parsed.vista === "mappa";

  const today = todayInRome();
  const date = parsed.data ?? today;
  const [allSlots, closures, buildings] = await Promise.all([
    loadTimeSlots(),
    prisma.closureDay.findMany({ where: { startDate: { lte: date }, endDate: { gte: date } } }),
    getBuildings(),
  ]);
  const daySlots = slotsForDate(allSlots, date);
  const slot = daySlots.find((s) => s.order === parsed.ora) ?? currentOrNextSlot(daySlots, date);
  const closure = closureOn(closures, date);

  const params: Params = {
    data: parsed.data,
    ora: parsed.ora ? String(parsed.ora) : undefined,
    edificio: parsed.edificio,
    tipo: parsed.tipo,
    capienza: parsed.capienza ? String(parsed.capienza) : undefined,
    libere: parsed.libere,
    vista: parsed.vista,
    piano: parsed.piano,
    aula: parsed.aula,
    livello: parsed.livello,
  };
  const filters = {
    buildingId: parsed.edificio,
    type: parsed.tipo,
    minCapacity: parsed.capienza,
    onlyFree: Boolean(parsed.libere),
  };

  // Tutte le aule: l'elenco applica i filtri, la mappa attenua quelle che non corrispondono.
  const allRows = slot
    ? await getAvailability({ date, timeSlotId: slot.id, closed: Boolean(closure), role: user.role, filters: {} })
    : [];
  const rows = allRows.filter((row) => matchesFilters(row, filters));

  const count = (state: AvailabilityRow["state"]) => rows.filter((r) => r.state === state).length;
  const summary = (
    [
      [count("free"), "libera", "libere"],
      [count("lesson"), "a lezione", "a lezione"],
      [count("busy"), "occupata", "occupate"],
      [count("pending"), "in attesa", "in attesa"],
      [count("off"), "non prenotabile", "non prenotabili"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);

  const bookHref = (row: AvailabilityRow) =>
    `/prenota?${new URLSearchParams({ aula: row.id, data: date, ...(slot ? { ora: String(slot.order) } : {}) })}`;
  const weekHref = (row: AvailabilityRow) => `/aule/${row.id}?settimana=${date}`;
  const viewLink = (target: "elenco" | "mappa", text: string) => {
    const current = (target === "mappa") === mapView;
    return (
      <Link
        href={href(params, { vista: target === "mappa" ? "mappa" : undefined, aula: undefined, piano: undefined })}
        aria-current={current ? "true" : undefined}
        className={`px-4 py-2 text-sm ${
          current ? "bg-brand-700 font-semibold text-white" : "bg-white text-brand-700 hover:bg-subtle"
        } ${target === "mappa" ? "border-l border-control" : ""}`}
      >
        {text}
      </Link>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {raw.password === "aggiornata" ? <Alert kind="success">Password aggiornata.</Alert> : null}

      <PageHeader
        title="Disponibilità"
        subtitle={
          <>
            {capitalize(formatLongDateIt(date))}
            {slot ? ` · ${slot.label}, ${slot.startTime}–${slot.endTime}` : ""}
          </>
        }
        actions={
          <div role="group" aria-label="Vista" className="flex overflow-hidden rounded-md border border-control">
            {viewLink("elenco", "Elenco")}
            {viewLink("mappa", "Mappa")}
          </div>
        }
      />

      <Card className="flex flex-wrap items-end gap-5 p-4">
        <div className="flex flex-col gap-1.5">
          <span id="etichetta-data" className="text-[13px] font-semibold text-ink-soft">
            Data
          </span>
          <div className="flex flex-wrap gap-1.5">
            <Link
              href={href(params, { data: adjacentSchoolDay(allSlots, date, -1) })}
              aria-label="Giorno precedente"
              className={buttonClass("secondary", "md", "w-11 !px-0")}
            >
              <ChevronLeftIcon size={18} />
            </Link>
            <AutoSubmitForm action="/disponibilita" className="flex">
              {Object.entries(params)
                .filter(([k, v]) => k !== "data" && v)
                .map(([k, v]) => (
                  <input key={k} type="hidden" name={k} value={v} />
                ))}
              <input
                type="date"
                name="data"
                defaultValue={date}
                aria-labelledby="etichetta-data"
                className="h-11 rounded-md border border-control bg-white px-3 text-[15px]"
              />
              <button type="submit" className="sr-only">
                Vai alla data
              </button>
            </AutoSubmitForm>
            <Link
              href={href(params, { data: adjacentSchoolDay(allSlots, date, 1) })}
              aria-label="Giorno successivo"
              className={buttonClass("secondary", "md", "w-11 !px-0")}
            >
              <ChevronRightIcon size={18} />
            </Link>
            {date !== today ? (
              <Link href={href(params, { data: undefined, ora: undefined })} className={buttonClass("secondary")}>
                Oggi
              </Link>
            ) : null}
          </div>
        </div>

        {daySlots.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <span id="etichetta-ora" className="text-[13px] font-semibold text-ink-soft">
              Ora
            </span>
            <ul aria-labelledby="etichetta-ora" className="flex flex-wrap gap-1.5">
              {daySlots.map((s) => {
                const current = s.id === slot?.id;
                return (
                  <li key={s.id}>
                    <Link
                      href={href(params, { ora: String(s.order) })}
                      aria-current={current ? "true" : undefined}
                      title={`${s.startTime}–${s.endTime}`}
                      className={`flex h-11 min-w-[52px] items-center justify-center rounded-md border px-2 text-[15px] ${
                        current
                          ? "border-brand-700 bg-brand-700 font-semibold text-white"
                          : "border-control bg-white text-ink hover:bg-subtle"
                      }`}
                    >
                      {s.label.replace(/\s*ora$/, "")}
                      <span className="sr-only"> ora, {s.startTime}–{s.endTime}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <AutoSubmitForm action="/disponibilita" className="flex flex-wrap items-end gap-3 lg:ml-auto">
          {params.data ? <input type="hidden" name="data" value={params.data} /> : null}
          {params.ora ? <input type="hidden" name="ora" value={params.ora} /> : null}
          {(["vista", "piano", "livello", ...(mapView ? ["edificio"] : [])] as const).map((k) =>
            params[k] ? <input key={k} type="hidden" name={k} value={params[k]} /> : null,
          )}
          <label className={`flex-col gap-1.5 text-[13px] font-semibold text-ink-soft ${mapView ? "hidden" : "flex"}`}>
            Edificio
            <select
              name={mapView ? undefined : "edificio"}
              defaultValue={params.edificio ?? ""}
              className="h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink"
            >
              <option value="">Tutti</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Tipo
            <select
              name="tipo"
              defaultValue={params.tipo ?? ""}
              className="h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink"
            >
              <option value="">Tutti</option>
              {Object.entries(ROOM_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Posti minimi
            <input
              type="number"
              name="capienza"
              min={1}
              max={500}
              inputMode="numeric"
              defaultValue={params.capienza ?? ""}
              className="h-11 w-24 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink"
            />
          </label>
          <label className="flex h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="libere" value="1" defaultChecked={Boolean(params.libere)} className="size-[18px]" />
            Solo libere
          </label>
          <button type="submit" className={buttonClass("secondary", "md", "sr-only focus:not-sr-only")}>
            Applica filtri
          </button>
        </AutoSubmitForm>
      </Card>

      {closure ? <Alert kind="warning">Scuola chiusa: {closure.reason}. Non si può prenotare in questa data.</Alert> : null}

      {!slot ? (
        <Card className="p-6">
          <p className="text-ink-soft">Nessuna lezione prevista in questo giorno.</p>
        </Card>
      ) : mapView ? (
        <MapView
          rows={allRows}
          buildings={buildings}
          params={params}
          filters={filters}
          layer={parsed.livello ?? "stato"}
          bookHref={bookHref}
          weekHref={weekHref}
        />
      ) : rows.length === 0 ? (
        <Card className="p-6">
          <p className="text-ink-soft">Nessuna aula corrisponde ai filtri scelti.</p>
        </Card>
      ) : (
        <>
          <p className="text-sm text-ink-soft">
            <strong>{rows.length === 1 ? "1 aula" : `${rows.length} aule`}</strong>
            {summary.map((part) => ` · ${part}`).join("")}
          </p>

          {/* Tabella da tablet in su */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
              <caption className="sr-only">Stato delle aule nell&apos;ora selezionata</caption>
              <thead>
                <tr className="bg-subtle text-left text-[13px] text-ink-soft">
                  <th scope="col" className="w-[27%] border-b border-line px-3.5 py-2.5 font-semibold">Aula</th>
                  <th scope="col" className="w-[17%] border-b border-line px-3.5 py-2.5 font-semibold">Dove</th>
                  <th scope="col" className="w-[7%] border-b border-line px-3.5 py-2.5 font-semibold">Posti</th>
                  <th scope="col" className="w-[16%] border-b border-line px-3.5 py-2.5 font-semibold">Attrezzatura</th>
                  <th scope="col" className="w-[22%] border-b border-line px-3.5 py-2.5 font-semibold">Stato</th>
                  <th scope="col" className="w-[11%] border-b border-line px-3.5 py-2.5">
                    <span className="sr-only">Azione</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="[&:last-child>*]:border-b-0">
                    <th scope="row" className="border-b border-line-soft px-3.5 py-3 text-left font-normal">
                      <Link href={weekHref(row)} className="block font-semibold text-ink underline-offset-2 hover:underline">
                        {row.name}
                        <span className="sr-only">, settimana dell&apos;aula</span>
                      </Link>
                      <span className="block text-[13px] text-muted">
                        {row.code}
                        {row.requiresApproval ? " · richiede approvazione" : ""}
                      </span>
                    </th>
                    <td className="border-b border-line-soft px-3.5 py-3">
                      {row.buildingName}
                      <span className="block text-[13px] text-muted">{row.floorLabel}</span>
                    </td>
                    <td className="border-b border-line-soft px-3.5 py-3">{row.capacity ?? "—"}</td>
                    <td className="border-b border-line-soft px-3.5 py-3 text-ink-soft">
                      {row.equipment.join(", ") || "—"}
                    </td>
                    <td className="border-b border-line-soft px-3.5 py-3">
                      <StateCell row={row} />
                    </td>
                    <td className="border-b border-line-soft px-3.5 py-3 text-right">
                      <BookAction row={row} bookHref={bookHref(row)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Schede su smartphone */}
          <ul className="flex flex-col gap-2.5 md:hidden">
            {rows.map((row) => (
              <li key={row.id}>
                <Card className="flex flex-col gap-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-bold">
                        <Link href={weekHref(row)} className="underline-offset-2 hover:underline">
                          {row.name}
                          <span className="sr-only">, settimana dell&apos;aula</span>
                        </Link>
                      </h2>
                      <p className="text-[13px] text-muted">
                        {row.code} · {row.buildingName}, {row.floorLabel.toLowerCase()}
                        {row.capacity ? ` · ${row.capacity} posti` : ""}
                      </p>
                      {row.occupant ? (
                        <p className="mt-1 text-[13px] text-ink-soft">{occupantText(row.occupant)}</p>
                      ) : null}
                    </div>
                    <span className="flex-none">
                      <StatusBadge state={row.state} />
                    </span>
                  </div>
                  {row.canBook ? (
                    <ButtonLink href={bookHref(row)} className="w-full" aria-label={`${row.requiresApproval ? "Richiedi" : "Prenota"} ${row.name}`}>
                      {row.requiresApproval ? "Richiedi" : "Prenota"}
                    </ButtonLink>
                  ) : row.state === "free" && row.reserved ? (
                    <p className="text-[13px] text-muted">Riservata allo staff</p>
                  ) : null}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

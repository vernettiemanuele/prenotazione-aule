// Vista "Mappa" della disponibilità (SPEC §6.1): edificio → piano → riquadri colorati per stato
// (o per disciplina), pannello di dettaglio dell'aula scelta con "Prenota" e vista settimanale.
import Link from "next/link";
import type { AvailabilityFilters, AvailabilityRow } from "@/lib/server/booking-queries";
import { matchesFilters } from "@/lib/server/booking-filters";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { FloorMap, type MapTile } from "@/components/floor-map";
import { TabLinks } from "@/components/tab-links";
import { CloseIcon } from "@/components/icons";
import { StatusBadge } from "@/components/status-badge";
import { ButtonLink, Card } from "@/components/ui";
import { availabilityHref, occupantText, STATE_TEXT, type Params } from "./shared";

type Building = { id: string; name: string; floors: { id: string; label: string; gridWidth: number; gridHeight: number }[] };

const SHORT_STATE = { ...STATE_TEXT, off: "Non pren." } as const;

function RoomPanel({
  row,
  closeHref,
  bookHref,
  weekHref,
}: {
  row: AvailabilityRow;
  closeHref: string;
  bookHref: string;
  weekHref: string;
}) {
  const facts = [
    ["Dove", `${row.buildingName}, ${row.floorLabel.toLowerCase()}`],
    ["Tipo", ROOM_TYPE_LABELS[row.type]],
    ["Posti", row.capacity ? String(row.capacity) : null],
    ["Attrezzatura", row.equipment.join(", ") || null],
    ["Disciplina", row.discipline?.name ?? null],
  ].filter((f): f is [string, string] => Boolean(f[1]));

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold leading-tight">{row.name}</h2>
          <p className="text-[13px] text-muted">
            {row.code}
            {row.requiresApproval ? " · richiede approvazione" : ""}
            {row.reserved ? " · riservata allo staff" : ""}
          </p>
        </div>
        <Link href={closeHref} scroll={false} aria-label="Chiudi il dettaglio" className="rounded p-1 text-muted hover:bg-subtle">
          <CloseIcon size={18} />
        </Link>
      </div>
      <div className="flex flex-col items-start gap-1">
        <StatusBadge state={row.state} />
        {row.occupant ? <p className="text-sm text-ink-soft">{occupantText(row.occupant)}</p> : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {row.notes ? <p className="text-[13px] text-ink-soft">{row.notes}</p> : null}
      <div className="flex flex-wrap gap-2">
        {row.canBook ? (
          <ButtonLink href={bookHref} size="sm" aria-label={`${row.requiresApproval ? "Richiedi" : "Prenota"} ${row.name}`}>
            {row.requiresApproval ? "Richiedi" : "Prenota"}
          </ButtonLink>
        ) : null}
        <ButtonLink href={weekHref} size="sm" variant="secondary">
          Settimana dell&apos;aula
        </ButtonLink>
      </div>
    </Card>
  );
}

export function MapView({
  rows,
  buildings,
  params,
  filters,
  layer,
  bookHref,
  weekHref,
}: {
  rows: AvailabilityRow[];
  buildings: Building[];
  params: Params;
  filters: AvailabilityFilters;
  layer: "stato" | "discipline";
  bookHref: (row: AvailabilityRow) => string;
  weekHref: (row: AvailabilityRow) => string;
}) {
  const selectedRoom = rows.find((r) => r.id === params.aula) ?? null;
  // Edificio e piano: quelli scelti, altrimenti quelli dell'aula selezionata, altrimenti i primi.
  const building =
    buildings.find((b) => b.id === params.edificio) ??
    buildings.find((b) => b.id === selectedRoom?.buildingId) ??
    buildings[0];
  const floor =
    building?.floors.find((f) => f.id === params.piano) ??
    building?.floors.find((f) => f.id === selectedRoom?.floorId) ??
    building?.floors[0];
  if (!building || !floor) return <Card className="p-6 text-ink-soft">Nessun edificio configurato.</Card>;

  const here = { ...params, edificio: building.id, piano: floor.id };
  const floorRows = rows.filter((r) => r.floorId === floor.id);
  const placed = floorRows.filter((r): r is AvailabilityRow & { rect: NonNullable<AvailabilityRow["rect"]> } => r.rect !== null);
  const unplaced = floorRows.filter((r) => r.rect === null);
  const filtering = Boolean(filters.type || filters.minCapacity || filters.onlyFree);
  const panelRow = selectedRoom && selectedRoom.floorId === floor.id ? selectedRoom : null;

  const tiles: MapTile[] = placed.map((row) => {
    const stateText = STATE_TEXT[row.state].toLowerCase();
    const detail = row.occupant ? `, ${occupantText(row.occupant)}` : "";
    const byDiscipline = layer === "discipline";
    return {
      id: row.id,
      code: row.code,
      rect: row.rect,
      href: availabilityHref(here, { aula: row.id === params.aula ? undefined : row.id }),
      ariaLabel: byDiscipline
        ? `${row.code}, ${row.name}: ${row.discipline?.name ?? "nessuna disciplina"}, ${stateText}`
        : `${row.code}, ${row.name}: ${stateText}${detail}`,
      caption: byDiscipline ? row.discipline?.name : SHORT_STATE[row.state],
      state: byDiscipline ? undefined : row.state,
      color: byDiscipline ? (row.discipline?.color ?? null) : undefined,
      selected: row.id === params.aula,
      dimmed: filtering && !matchesFilters(row, { ...filters, buildingId: undefined }),
    };
  });

  const disciplines = [
    ...new Map(placed.filter((r) => r.discipline).map((r) => [r.discipline!.name, r.discipline!])).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2.5">
        <TabLinks
          label="Edificio"
          items={buildings.map((b) => ({
            key: b.id,
            text: b.name,
            href: availabilityHref(params, { edificio: b.id, piano: undefined, aula: undefined }),
            current: b.id === building.id,
          }))}
        />
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <TabLinks
            label="Piano"
            items={building.floors.map((f) => ({
              key: f.id,
              text: f.label,
              href: availabilityHref(here, { piano: f.id, aula: undefined }),
              current: f.id === floor.id,
            }))}
          />
          <TabLinks
            label="Colori della mappa"
            items={[
              { key: "stato", text: "Stato", href: availabilityHref(here, { livello: undefined }), current: layer === "stato" },
              {
                key: "discipline",
                text: "Discipline",
                href: availabilityHref(here, { livello: "discipline" }),
                current: layer === "discipline",
              },
            ]}
          />
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-2.5">
          <FloorMap
            gridWidth={floor.gridWidth}
            gridHeight={floor.gridHeight}
            tiles={tiles}
            label={`Mappa: ${building.name}, ${floor.label.toLowerCase()}`}
          />
          {layer === "stato" ? (
            <ul aria-label="Legenda" className="flex flex-wrap items-center gap-2 text-[13px] text-ink-soft">
              {(["free", "lesson", "busy", "pending", "off"] as const).map((s) => (
                <li key={s}>
                  <StatusBadge state={s} />
                </li>
              ))}
              {filtering ? <li>· Riquadri attenuati: non corrispondono ai filtri</li> : null}
            </ul>
          ) : (
            <ul aria-label="Legenda delle discipline" className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px] text-ink-soft">
              {disciplines.map((d) => (
                <li key={d.name} className="flex items-center gap-1.5">
                  <span aria-hidden className="size-3.5 rounded-sm border" style={{ backgroundColor: `${d.color}40`, borderColor: d.color }} />
                  {d.name}
                </li>
              ))}
            </ul>
          )}
          {unplaced.length > 0 ? (
            <p className="text-[13px] text-muted">
              Non ancora posizionate sulla mappa:{" "}
              {unplaced.map((r, i) => (
                <span key={r.id}>
                  {i > 0 ? ", " : ""}
                  <Link href={availabilityHref(here, { aula: r.id })} scroll={false} className="text-brand-700 underline">
                    {r.code}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
        </div>

        {panelRow ? (
          <RoomPanel
            row={panelRow}
            closeHref={availabilityHref(here, { aula: undefined })}
            bookHref={bookHref(panelRow)}
            weekHref={weekHref(panelRow)}
          />
        ) : (
          <Card className="p-4 text-sm text-ink-soft">Seleziona un&apos;aula sulla mappa per vederne i dettagli e prenotarla.</Card>
        )}
      </div>
    </div>
  );
}

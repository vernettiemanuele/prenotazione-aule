import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { roomRect } from "@/lib/map";
import { FloorMap, MAP_UNIT, type MapTile } from "@/components/floor-map";
import { TabLinks } from "@/components/tab-links";
import { Card, PageHeader, SectionTitle } from "@/components/ui";
import { FloorGridForm, RoomPositionForm } from "./map-forms";

export const metadata: Metadata = { title: "Mappa delle aule" };

export default async function MapEditorPage({ searchParams }: PageProps<"/admin/mappa">) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const pick = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);

  const buildings = await prisma.building.findMany({
    orderBy: { order: "asc" },
    include: {
      floors: {
        orderBy: { order: "asc" },
        include: {
          rooms: {
            orderBy: { code: "asc" },
            select: { id: true, code: true, name: true, active: true, mapX: true, mapY: true, mapWidth: true, mapHeight: true, discipline: { select: { color: true } } },
          },
        },
      },
    },
  });
  const building = buildings.find((b) => b.id === pick("edificio")) ?? buildings[0];
  const floor = building?.floors.find((f) => f.id === pick("piano")) ?? building?.floors[0];
  if (!building || !floor) return <PageHeader title="Mappa delle aule" subtitle="Nessun edificio configurato." />;

  const base = (changes: Record<string, string | undefined>) => {
    const merged = { edificio: building.id, piano: floor.id, aula: pick("aula"), ...changes };
    const qs = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => Boolean(e[1])));
    return `/admin/mappa?${qs}`;
  };
  const selected = floor.rooms.find((r) => r.id === pick("aula")) ?? null;
  const placed = floor.rooms.flatMap((r) => {
    const rect = roomRect(r);
    return rect ? [{ room: r, rect }] : [];
  });
  const unplaced = floor.rooms.filter((r) => !roomRect(r));

  const tiles: MapTile[] = placed.map(({ room, rect }) => ({
    id: room.id,
    code: room.code,
    rect,
    href: base({ aula: room.id === selected?.id ? undefined : room.id }),
    ariaLabel: `${room.code}, ${room.name}: colonna ${rect.x}, riga ${rect.y}, ${rect.width} × ${rect.height}`,
    caption: `${rect.width}×${rect.height}`,
    color: room.discipline?.color ?? null,
    state: room.discipline ? undefined : "off",
    selected: room.id === selected?.id,
    dimmed: !room.active,
  }));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Mappa delle aule"
        subtitle="Scegli un'aula sulla mappa (o dall'elenco delle non posizionate) e indica la sua posizione sulla griglia del piano."
        actions={
          <Link href="/admin" className="text-sm text-brand-700 underline">
            Torna all&apos;amministrazione
          </Link>
        }
      />
      <div className="flex flex-col gap-2.5">
        <TabLinks
          label="Edificio"
          items={buildings.map((b) => ({
            key: b.id,
            text: b.name,
            href: `/admin/mappa?edificio=${b.id}`,
            current: b.id === building.id,
          }))}
        />
        <TabLinks
          label="Piano"
          items={building.floors.map((f) => ({
            key: f.id,
            text: f.label,
            href: base({ piano: f.id, aula: undefined }),
            current: f.id === floor.id,
          }))}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-2">
          <FloorMap
            gridWidth={floor.gridWidth}
            gridHeight={floor.gridHeight}
            tiles={tiles}
            label={`Mappa: ${building.name}, ${floor.label.toLowerCase()}`}
          />
          <p className="text-[13px] text-muted">
            Griglia di {floor.gridWidth} colonne × {floor.gridHeight} righe (una cella = {MAP_UNIT} px). Colonna 0 e riga 0
            sono in alto a sinistra. Le aule disattivate sono attenuate.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3 p-4">
            {selected ? (
              <>
                <div>
                  <h2 className="text-lg font-bold leading-tight">{selected.name}</h2>
                  <p className="text-[13px] text-muted">
                    {selected.code}
                    {roomRect(selected) ? "" : " · non ancora posizionata"}
                  </p>
                </div>
                <RoomPositionForm
                  key={selected.id}
                  roomId={selected.id}
                  rect={roomRect(selected)}
                  grid={{ width: floor.gridWidth, height: floor.gridHeight }}
                />
              </>
            ) : (
              <p className="text-sm text-ink-soft">Seleziona un&apos;aula per modificarne la posizione.</p>
            )}
          </Card>

          <Card className="flex flex-col gap-2 p-4">
            <SectionTitle>Non posizionate</SectionTitle>
            {unplaced.length === 0 ? (
              <p className="text-sm text-ink-soft">Tutte le aule del piano sono sulla mappa.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {unplaced.map((r) => (
                  <li key={r.id}>
                    <Link href={base({ aula: r.id })} className="text-sm text-brand-700 underline" aria-current={r.id === selected?.id ? "true" : undefined}>
                      {r.code}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="flex flex-col gap-3 p-4">
            <SectionTitle>Griglia del piano</SectionTitle>
            <FloorGridForm key={floor.id} floorId={floor.id} width={floor.gridWidth} height={floor.gridHeight} />
          </Card>
        </div>
      </div>
    </div>
  );
}

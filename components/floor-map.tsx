// Mappa schematica di un piano (SPEC §6.1): ogni aula è un riquadro posizionato sulla griglia.
// Riquadri come link HTML (non SVG): raggiungibili da tastiera e con un nome accessibile completo.
import Link from "next/link";
import type { RoomState } from "@/lib/booking/status";
import type { MapRect } from "@/lib/map";

/** Lato di una cella della griglia, in pixel. */
export const MAP_UNIT = 30;

const TONES: Record<RoomState, string> = {
  free: "bg-free-bg border-free-line text-free-ink",
  lesson: "bg-lesson-bg border-lesson-line text-lesson-ink",
  busy: "bg-busy-bg border-busy-line text-busy-ink",
  pending: "bg-pending-bg border-pending-line text-pending-ink border-dashed",
  off: "bg-off-bg border-off-line text-off-ink",
};

export type MapTile = {
  id: string;
  code: string;
  rect: MapRect;
  href: string;
  /** Nome accessibile completo, es. "79L1, Laboratorio Chimica biennio: libera". */
  ariaLabel: string;
  /** Seconda riga visibile (stato abbreviato o disciplina). */
  caption?: string;
  /** Colore per stato oppure, nel livello discipline, colore esadecimale della disciplina. */
  state?: RoomState;
  color?: string | null;
  selected?: boolean;
  dimmed?: boolean;
};

export function FloorMap({
  gridWidth,
  gridHeight,
  tiles,
  label,
}: {
  gridWidth: number;
  gridHeight: number;
  tiles: MapTile[];
  label: string;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-white p-3">
      <div
        role="group"
        aria-label={label}
        className="relative"
        style={{
          width: gridWidth * MAP_UNIT,
          height: gridHeight * MAP_UNIT,
          backgroundImage:
            "linear-gradient(to right, var(--color-line-soft) 1px, transparent 1px), linear-gradient(to bottom, var(--color-line-soft) 1px, transparent 1px)",
          backgroundSize: `${MAP_UNIT}px ${MAP_UNIT}px`,
        }}
      >
        {tiles.map((tile) => {
          const tone = tile.state ? TONES[tile.state] : "border-line text-ink";
          const style = {
            left: tile.rect.x * MAP_UNIT + 1,
            top: tile.rect.y * MAP_UNIT + 1,
            width: tile.rect.width * MAP_UNIT - 2,
            height: tile.rect.height * MAP_UNIT - 2,
            ...(tile.color ? { backgroundColor: `${tile.color}40`, borderColor: tile.color } : {}),
          };
          return (
            <Link
              key={tile.id}
              href={tile.href}
              scroll={false}
              aria-label={tile.ariaLabel}
              aria-current={tile.selected ? "true" : undefined}
              title={tile.ariaLabel}
              style={style}
              className={`absolute flex flex-col items-center justify-center overflow-hidden rounded border-2 px-0.5 text-center leading-tight transition-shadow hover:shadow-md focus-visible:z-10 ${tone} ${
                tile.selected ? "z-10 outline-3 outline-offset-1 outline-brand-700" : ""
              } ${tile.dimmed ? "opacity-35" : ""}`}
            >
              <span className="text-[12px] font-bold">{tile.code}</span>
              {tile.caption && tile.rect.height >= 2 ? (
                <span className="max-w-full truncate text-[10.5px] font-medium">{tile.caption}</span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

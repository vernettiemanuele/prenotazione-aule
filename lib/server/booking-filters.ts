// Filtri della pagina di disponibilità, condivisi da elenco e mappa.
import type { RoomType } from "@/lib/generated/prisma/enums";
import type { RoomState } from "@/lib/booking/status";

export type AvailabilityFilters = {
  buildingId?: string;
  type?: RoomType;
  minCapacity?: number;
  onlyFree?: boolean;
};

/** L'aula corrisponde ai filtri della pagina di disponibilità? */
export function matchesFilters(
  row: { buildingId: string; type: RoomType; capacity: number | null; state: RoomState },
  filters: AvailabilityFilters,
): boolean {
  if (filters.buildingId && row.buildingId !== filters.buildingId) return false;
  if (filters.type && row.type !== filters.type) return false;
  if (filters.minCapacity && (row.capacity ?? 0) < filters.minCapacity) return false;
  if (filters.onlyFree && row.state !== "free") return false;
  return true;
}


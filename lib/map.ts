// Mappa schematica dei piani (SPEC §6.1): posizioni delle aule su una griglia. Funzioni pure.

export type MapRect = { x: number; y: number; width: number; height: number };

export type PlacedRoom = { id: string; code: string; rect: MapRect };

/** Posizione dell'aula, se è stata posizionata (tutti e quattro i valori presenti). */
export function roomRect(room: {
  mapX: number | null;
  mapY: number | null;
  mapWidth: number | null;
  mapHeight: number | null;
}): MapRect | null {
  const { mapX: x, mapY: y, mapWidth: width, mapHeight: height } = room;
  if (x === null || y === null || width === null || height === null) return null;
  return { x, y, width, height };
}

/** Due rettangoli si sovrappongono se condividono un'area (toccarsi sul bordo è ammesso). */
export function rectsOverlap(a: MapRect, b: MapRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Errori di una posizione rispetto alla griglia del piano. */
export function placementErrors(rect: MapRect, grid: { width: number; height: number }): string[] {
  const errors: string[] = [];
  const values = [rect.x, rect.y, rect.width, rect.height];
  if (values.some((v) => !Number.isInteger(v))) return ["Le coordinate devono essere numeri interi."];
  if (rect.x < 0 || rect.y < 0) errors.push("X e Y non possono essere negativi.");
  if (rect.width < 1 || rect.height < 1) errors.push("Larghezza e altezza devono essere almeno 1.");
  if (rect.x + rect.width > grid.width) errors.push(`L'aula esce dalla griglia a destra (larghezza del piano: ${grid.width}).`);
  if (rect.y + rect.height > grid.height) errors.push(`L'aula esce dalla griglia in basso (altezza del piano: ${grid.height}).`);
  return errors;
}

/** Aule del piano che si sovrappongono a `rect` (esclusa l'aula stessa). */
export function overlappingRooms(rect: MapRect, others: PlacedRoom[], selfId?: string): PlacedRoom[] {
  return others.filter((o) => o.id !== selfId && rectsOverlap(rect, o.rect));
}

/** La griglia deve contenere tutte le aule già posizionate sul piano. */
export function minimumGrid(rooms: PlacedRoom[]): { width: number; height: number } {
  return {
    width: Math.max(1, ...rooms.map((r) => r.rect.x + r.rect.width)),
    height: Math.max(1, ...rooms.map((r) => r.rect.y + r.rect.height)),
  };
}

// Raggruppamento delle righe Booking per l'interfaccia (SPEC §5: una riga per fascia,
// "raggruppate nell'interfaccia"). Funzioni pure.

type SlotLike = { order: number; label: string; startTime: string; endTime: string };

export type GroupableRow = {
  id: string;
  batchId: string | null;
  date: string;
  timeSlot: SlotLike;
};

export type BookingGroup<T extends GroupableRow> = {
  /** batchId, oppure l'id della riga per le prenotazioni senza gruppo. */
  key: string;
  date: string;
  rows: T[];
  first: T;
  last: T;
};

/** Raggruppa per batchId (le ore prenotate insieme), ordina per data e ora. */
export function groupBookings<T extends GroupableRow>(rows: T[]): BookingGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const key = row.batchId ?? row.id;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => a.timeSlot.order - b.timeSlot.order);
      return { key, date: sorted[0].date, rows: sorted, first: sorted[0], last: sorted[sorted.length - 1] };
    })
    .sort((a, b) => (a.date === b.date ? a.first.timeSlot.order - b.first.timeSlot.order : a.date < b.date ? -1 : 1));
}

/** ["3ª ora", "4ª ora"] → "3ª–4ª ora"; una sola fascia → la sua etichetta. */
export function formatSlotRange(first: SlotLike, last: SlotLike): string {
  if (first.order === last.order) return first.label;
  const short = (label: string) => label.replace(/\s*ora$/i, "");
  return `${short(first.label)}–${short(last.label)} ora`;
}

/** "09:50–11:50" */
export function formatTimeRange(first: SlotLike, last: SlotLike): string {
  return `${first.startTime}–${last.endTime}`;
}

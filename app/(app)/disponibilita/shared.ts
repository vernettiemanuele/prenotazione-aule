import type { Occupant } from "@/lib/server/booking-queries";

// Parametri dell'URL della pagina di disponibilità: ogni link cambia solo ciò che serve.
export type Params = Record<string, string | undefined>;

export function availabilityHref(params: Params, changes: Params) {
  const merged = { ...params, ...changes };
  const query = new URLSearchParams(Object.entries(merged).filter((e): e is [string, string] => Boolean(e[1])));
  const qs = query.toString();
  return qs ? `/disponibilita?${qs}` : "/disponibilita";
}

export function occupantText(o: Occupant) {
  const who = [o.className, o.ownerName].filter(Boolean).join(" · ");
  return o.purpose ? `${who} — ${o.purpose}` : who;
}

export const STATE_TEXT = {
  free: "Libera",
  lesson: "Lezione",
  busy: "Occupata",
  pending: "In attesa",
  off: "Non prenotabile",
} as const;

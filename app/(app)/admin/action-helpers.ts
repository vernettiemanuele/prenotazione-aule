// Utilità comuni alle Server Actions dell'area admin (non è un modulo "use server").
import { forbidden } from "next/navigation";
import { BookingError } from "@/lib/booking/errors";
import type { ConfigChangeState } from "@/components/config-change-form";
import type { ConfigChangeResult } from "@/lib/server/config-change";

export const text = (data: FormData, key: string, max = 200) => String(data.get(key) ?? "").trim().slice(0, max);

export function optionalInt(data: FormData, key: string): number | null | "invalid" {
  const raw = text(data, key, 10);
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : "invalid";
}

export const confirmOpts = (data: FormData) => ({ confirm: data.get("confirm") === "1", reason: text(data, "reason") || null });

/** Errori di dominio → messaggi nel form; permessi negati → 403. */
export function actionFailure(error: unknown): { errors: string[] } {
  if (error instanceof BookingError) {
    if (error.code === "FORBIDDEN") forbidden();
    return { errors: error.messages };
  }
  throw error;
}

/** Converte l'esito di una modifica di configurazione nello stato del form. */
export function configOutcome<T>(result: ConfigChangeResult<T>, done: string): ConfigChangeState {
  if (result.kind === "preview") return { impact: result.impact };
  const cancelled = result.cancelled
    ? ` ${result.cancelled === 1 ? "Annullata 1 prenotazione" : `Annullate ${result.cancelled} prenotazioni`}.`
    : "";
  return { done: `${done}${cancelled}` };
}

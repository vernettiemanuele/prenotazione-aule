"use server";

import { forbidden, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import { cancelBookingGroup } from "@/lib/server/booking-service";
import { cancelSeries } from "@/lib/server/series-service";

export type CancelState = { error?: string };

const MODES = ["one", "following", "all"] as const;

/** Annulla una prenotazione (gruppo di ore) oppure, se c'è seriesId, una parte di una serie. */
export async function cancelBookingAction(_prev: CancelState, formData: FormData): Promise<CancelState> {
  const user = await requireUser();
  const key = String(formData.get("key") ?? "");
  const seriesId = String(formData.get("seriesId") ?? "");
  const mode = MODES.find((m) => m === formData.get("mode"));
  const pivotDate = String(formData.get("date") ?? "") || undefined;
  const reason = String(formData.get("reason") ?? "").slice(0, 200);

  try {
    if (seriesId) {
      if (!mode) return { error: "Scelta non valida." };
      await cancelSeries(user, { seriesId, mode, pivotDate, reason });
    } else {
      if (!key) return { error: "Prenotazione non valida." };
      await cancelBookingGroup(user, key, reason);
    }
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { error: error.messages.join(" ") };
    }
    throw error;
  }
  redirect("/prenotazioni?esito=annullata");
}

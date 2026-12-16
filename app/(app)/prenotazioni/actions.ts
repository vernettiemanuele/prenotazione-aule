"use server";

import { forbidden, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import { cancelBookingGroup } from "@/lib/server/booking-service";

export type CancelState = { error?: string };

export async function cancelBookingAction(_prev: CancelState, formData: FormData): Promise<CancelState> {
  const user = await requireUser();
  const key = String(formData.get("key") ?? "");
  const reason = String(formData.get("reason") ?? "").slice(0, 200);
  if (!key) return { error: "Prenotazione non valida." };

  try {
    await cancelBookingGroup(user, key, reason);
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { error: error.messages.join(" ") };
    }
    throw error;
  }
  redirect("/prenotazioni?esito=annullata");
}

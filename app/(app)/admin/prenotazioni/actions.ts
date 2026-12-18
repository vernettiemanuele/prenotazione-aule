"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import type { ActionState } from "@/components/action-form";
import { cancelBookingGroup } from "@/lib/server/booking-service";
import { actionFailure, text } from "../action-helpers";

/** Annullamento di una singola ora dall'elenco dell'admin (motivo obbligatorio, visibile al docente). */
export async function adminCancelAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  const reason = text(data, "reason");
  if (!reason) return { errors: ["Indica il motivo."] };
  try {
    await cancelBookingGroup(admin, text(data, "id", 40), reason);
    revalidatePath("/admin/prenotazioni");
    return { done: "Annullata." };
  } catch (error) {
    return actionFailure(error);
  }
}

"use server";

import { forbidden, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import { decideRequest } from "@/lib/server/approval-service";

export type DecisionState = { error?: string };

export async function decideAction(_prev: DecisionState, formData: FormData): Promise<DecisionState> {
  const user = await requireRole("STAFF");
  const key = String(formData.get("key") ?? "");
  const decision = formData.get("decision") === "reject" ? "reject" : "approve";
  const reason = String(formData.get("reason") ?? "").slice(0, 200);
  try {
    await decideRequest(user, { key, decision, reason });
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { error: error.messages.join(" ") };
    }
    throw error;
  }
  revalidatePath("/", "layout");
  redirect(`/approvazioni?esito=${decision === "approve" ? "approvata" : "rifiutata"}`);
}

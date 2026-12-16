"use server";

import { forbidden, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import { createSingleBooking } from "@/lib/server/booking-service";
import { newBookingSchema, OTHER_CLASS } from "@/lib/validation/booking";

export type BookingFormState = {
  errors?: string[];
  fieldErrors?: Partial<Record<"timeSlotIds" | "classId" | "classNote" | "purpose", string[]>>;
  values?: { classId?: string; classNote?: string; purpose?: string; ownerId?: string; timeSlotIds?: string[] };
};

export async function createBookingAction(_prev: BookingFormState, formData: FormData): Promise<BookingFormState> {
  const user = await requireUser();

  const input = {
    roomId: String(formData.get("roomId") ?? ""),
    date: String(formData.get("date") ?? ""),
    timeSlotIds: formData.getAll("timeSlotIds").map(String),
    classId: String(formData.get("classId") ?? ""),
    classNote: String(formData.get("classNote") ?? ""),
    purpose: String(formData.get("purpose") ?? ""),
    ownerId: String(formData.get("ownerId") ?? "") || undefined,
  };
  const values = {
    classId: input.classId,
    classNote: input.classNote,
    purpose: input.purpose,
    ownerId: input.ownerId,
    timeSlotIds: input.timeSlotIds,
  };

  const parsed = newBookingSchema.safeParse(input);
  if (!parsed.success) {
    const { fieldErrors, formErrors } = parsed.error.flatten();
    return { fieldErrors, errors: formErrors.length ? formErrors : undefined, values };
  }

  let status: string;
  try {
    const result = await createSingleBooking(user, {
      roomId: parsed.data.roomId,
      date: parsed.data.date,
      timeSlotIds: parsed.data.timeSlotIds,
      classId: parsed.data.classId === OTHER_CLASS ? null : parsed.data.classId,
      classNote: parsed.data.classId === OTHER_CLASS ? parsed.data.classNote : null,
      purpose: parsed.data.purpose,
      ownerId: parsed.data.ownerId,
    });
    status = result.status;
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { errors: error.messages, values };
    }
    throw error;
  }

  redirect(`/prenotazioni?esito=${status === "PENDING" ? "richiesta" : "creata"}`);
}

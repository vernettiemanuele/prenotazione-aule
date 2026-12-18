"use server";

import { forbidden, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import { createSingleBooking } from "@/lib/server/booking-service";
import { createSeries, previewSeries, type SeriesPreview } from "@/lib/server/series-service";
import { newBookingSchema, OTHER_CLASS } from "@/lib/validation/booking";

type Field = "timeSlotIds" | "classId" | "classNote" | "purpose" | "endDate";

export type BookingFormState = {
  errors?: string[];
  fieldErrors?: Partial<Record<Field, string[]>>;
  values?: {
    classId?: string;
    classNote?: string;
    purpose?: string;
    ownerId?: string;
    timeSlotIds?: string[];
    repeat?: boolean;
    endDate?: string;
  };
  /** Riepilogo della ricorrente, da confermare. */
  preview?: SeriesPreview;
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
    repeat: formData.get("repeat") === "1",
    endDate: String(formData.get("endDate") ?? "") || undefined,
    confirm: formData.get("confirm") === "1",
  };
  const values = {
    classId: input.classId,
    classNote: input.classNote,
    purpose: input.purpose,
    ownerId: input.ownerId,
    timeSlotIds: input.timeSlotIds,
    repeat: input.repeat,
    endDate: input.endDate,
  };

  const parsed = newBookingSchema.safeParse(input);
  if (!parsed.success) {
    const { fieldErrors, formErrors } = parsed.error.flatten();
    return { fieldErrors, errors: formErrors.length ? formErrors : undefined, values };
  }
  const data = parsed.data;
  const booking = {
    roomId: data.roomId,
    date: data.date,
    timeSlotIds: data.timeSlotIds,
    classId: data.classId === OTHER_CLASS ? null : data.classId,
    classNote: data.classId === OTHER_CLASS ? data.classNote : null,
    purpose: data.purpose,
    ownerId: data.ownerId,
  };

  let destination: string;
  try {
    if (data.repeat && data.endDate) {
      const seriesInput = { ...booking, endDate: data.endDate };
      if (!data.confirm) return { values, preview: await previewSeries(user, seriesInput) };
      const result = await createSeries(user, seriesInput);
      destination = `/prenotazioni?${new URLSearchParams({
        esito: result.status === "PENDING" ? "serie-richiesta" : "serie",
        n: String(result.created),
        c: String(result.conflicts),
        ...(result.pendingReason === "WEEKLY_LIMIT" ? { limite: "1" } : {}),
      })}`;
    } else {
      const result = await createSingleBooking(user, booking);
      destination = `/prenotazioni?esito=${result.status === "PENDING" ? "richiesta" : "creata"}${
        result.pendingReason === "WEEKLY_LIMIT" ? "&limite=1" : ""
      }`;
    }
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { errors: error.messages, values };
    }
    throw error;
  }

  redirect(destination);
}

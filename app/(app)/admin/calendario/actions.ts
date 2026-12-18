"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import type { ConfigChangeState } from "@/components/config-change-form";
import type { ActionState } from "@/components/action-form";
import type { RoomType } from "@/lib/generated/prisma/enums";
import {
  createClosure,
  createTimeSlot,
  deactivateTimeSlot,
  deleteClosure,
  deleteTimeSlot,
  reactivateTimeSlot,
  setWeeklyLimits,
  updateSettings,
  updateTimeSlot,
} from "@/lib/server/calendar-admin-service";
import { actionFailure, configOutcome, confirmOpts, optionalInt, text } from "../action-helpers";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";

const PATH = "/admin/calendario";

const days = (data: FormData) => data.getAll("days").map(Number).filter((d) => d >= 1 && d <= 7);
const slotInput = (data: FormData) => ({
  label: text(data, "label", 40),
  startTime: text(data, "startTime", 5),
  endTime: text(data, "endTime", 5),
  daysOfWeek: days(data),
});

export async function settingsAction(_prev: ConfigChangeState, data: FormData): Promise<ConfigChangeState> {
  const admin = await requireRole("ADMIN");
  try {
    const window = optionalInt(data, "singleBookingWindowDays");
    const result = await updateSettings(
      admin,
      {
        schoolYearStart: text(data, "schoolYearStart", 10),
        lastLessonDay: text(data, "lastLessonDay", 10),
        schoolYearEnd: text(data, "schoolYearEnd", 10),
        singleBookingWindowDays: typeof window === "number" ? window : NaN,
      },
      confirmOpts(data),
    );
    revalidatePath(PATH);
    return configOutcome(result, "Impostazioni salvate.");
  } catch (error) {
    return actionFailure(error);
  }
}

export async function createSlotAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  try {
    await createTimeSlot(admin, { ...slotInput(data), validFrom: text(data, "validFrom", 10) || null });
    revalidatePath(PATH);
    return { done: "Fascia creata." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function updateSlotAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  const id = text(data, "id", 40);
  try {
    const op = data.get("op");
    if (op === "delete") await deleteTimeSlot(admin, id);
    else if (op === "reactivate") await reactivateTimeSlot(admin, id);
    else await updateTimeSlot(admin, id, slotInput(data));
    revalidatePath(PATH);
    return { done: op === "delete" ? "Fascia eliminata." : op === "reactivate" ? "Fascia riattivata." : "Fascia salvata." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function deactivateSlotAction(_prev: ConfigChangeState, data: FormData): Promise<ConfigChangeState> {
  const admin = await requireRole("ADMIN");
  try {
    const result = await deactivateTimeSlot(admin, text(data, "id", 40), text(data, "fromDate", 10), confirmOpts(data));
    revalidatePath(PATH);
    return configOutcome(result, "Fascia disattivata.");
  } catch (error) {
    return actionFailure(error);
  }
}

export async function createClosureAction(_prev: ConfigChangeState, data: FormData): Promise<ConfigChangeState> {
  const admin = await requireRole("ADMIN");
  const startDate = text(data, "startDate", 10);
  try {
    const result = await createClosure(
      admin,
      { startDate, endDate: text(data, "endDate", 10) || startDate, reason: text(data, "closureReason", 120) },
      confirmOpts(data),
    );
    revalidatePath(PATH);
    return configOutcome(result, "Chiusura aggiunta.");
  } catch (error) {
    return actionFailure(error);
  }
}

export async function deleteClosureAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  try {
    await deleteClosure(admin, text(data, "id", 40));
    revalidatePath(PATH);
    return { done: "Chiusura eliminata." };
  } catch (error) {
    return actionFailure(error);
  }
}

export async function limitsAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  const limits: { roomType: RoomType; maxHoursPerWeek: number | null }[] = [];
  for (const type of Object.keys(ROOM_TYPE_LABELS) as RoomType[]) {
    const value = optionalInt(data, `limit-${type}`);
    if (value === "invalid") return { errors: ["Inserisci un numero intero di ore (o lascia vuoto)."] };
    limits.push({ roomType: type, maxHoursPerWeek: value });
  }
  try {
    await setWeeklyLimits(admin, limits);
    revalidatePath(PATH);
    return { done: "Limiti salvati." };
  } catch (error) {
    return actionFailure(error);
  }
}

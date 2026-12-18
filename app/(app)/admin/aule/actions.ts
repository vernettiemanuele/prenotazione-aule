"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import type { ActionState } from "@/components/action-form";
import type { ConfigChangeState } from "@/components/config-change-form";
import type { RoomType } from "@/lib/generated/prisma/enums";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { createRoom, updateRoom, type RoomInput } from "@/lib/server/room-admin-service";
import { actionFailure, configOutcome, confirmOpts, optionalInt, text } from "../action-helpers";

function roomInput(data: FormData): RoomInput | { errors: string[] } {
  const capacity = optionalInt(data, "capacity");
  if (capacity === "invalid") return { errors: ["Posti: inserisci un numero intero."] };
  const type = String(data.get("type"));
  return {
    name: text(data, "name", 120),
    code: text(data, "code", 20),
    type: (type in ROOM_TYPE_LABELS ? type : "OTHER") as RoomType,
    floorId: text(data, "floorId", 40),
    disciplineId: text(data, "disciplineId", 40) || null,
    capacity,
    equipment: text(data, "equipment", 500).split(","),
    bookable: data.get("bookable") === "on",
    active: data.get("active") === "on",
    bookingPolicy: data.get("bookingPolicy") === "STAFF_ONLY" ? "STAFF_ONLY" : "ALL",
    requiresApproval: data.get("requiresApproval") === "on",
    notes: text(data, "notes", 500) || null,
  };
}

export async function createRoomAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  const input = roomInput(data);
  if ("errors" in input) return input;
  let id: string;
  try {
    id = (await createRoom(admin, input))!.id;
  } catch (error) {
    return actionFailure(error);
  }
  revalidatePath("/admin/aule");
  redirect(`/admin/aule/${id}?creata=1`);
}

export async function updateRoomAction(_prev: ConfigChangeState, data: FormData): Promise<ConfigChangeState> {
  const admin = await requireRole("ADMIN");
  const input = roomInput(data);
  if ("errors" in input) return input;
  try {
    const result = await updateRoom(admin, text(data, "id", 40), input, confirmOpts(data));
    revalidatePath("/admin/aule");
    return configOutcome(result!, "Aula salvata.");
  } catch (error) {
    return actionFailure(error);
  }
}

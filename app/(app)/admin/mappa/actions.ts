"use server";

import { forbidden } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import { setFloorGrid, setRoomPosition } from "@/lib/server/map-service";

export type MapFormState = { errors?: string[]; done?: string };

const int = (formData: FormData, name: string) => {
  const raw = String(formData.get(name) ?? "").trim();
  return raw === "" ? NaN : Number(raw);
};

async function run(work: () => Promise<string>): Promise<MapFormState> {
  try {
    const done = await work();
    revalidatePath("/admin/mappa");
    revalidatePath("/disponibilita");
    return { done };
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { errors: error.messages };
    }
    throw error;
  }
}

export async function roomPositionAction(_prev: MapFormState, formData: FormData): Promise<MapFormState> {
  const user = await requireRole("ADMIN");
  const roomId = String(formData.get("roomId") ?? "");
  const remove = formData.get("op") === "remove";
  const rect = { x: int(formData, "x"), y: int(formData, "y"), width: int(formData, "width"), height: int(formData, "height") };
  if (!remove && Object.values(rect).some(Number.isNaN)) return { errors: ["Compila X, Y, larghezza e altezza."] };
  return run(async () => {
    await setRoomPosition(user, roomId, remove ? null : rect);
    return remove ? "Aula tolta dalla mappa." : "Posizione salvata.";
  });
}

export async function floorGridAction(_prev: MapFormState, formData: FormData): Promise<MapFormState> {
  const user = await requireRole("ADMIN");
  const floorId = String(formData.get("floorId") ?? "");
  return run(async () => {
    await setFloorGrid(user, floorId, { width: int(formData, "gridWidth"), height: int(formData, "gridHeight") });
    return "Griglia del piano aggiornata.";
  });
}

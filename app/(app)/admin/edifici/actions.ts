"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import type { ActionState } from "@/components/action-form";
import { deleteStructure, saveBuilding, saveDiscipline, saveFloor } from "@/lib/server/room-admin-service";
import { actionFailure, optionalInt, text } from "../action-helpers";

const PATH = "/admin/edifici";

/** Un'unica action per edifici, piani e discipline: `entity` e `op` dicono cosa fare. */
export async function structureAction(_prev: ActionState, data: FormData): Promise<ActionState> {
  const admin = await requireRole("ADMIN");
  const entity = text(data, "entity", 20);
  const id = text(data, "id", 40) || undefined;
  try {
    if (data.get("op") === "delete" && id) {
      if (entity !== "building" && entity !== "floor" && entity !== "discipline") return { errors: ["Richiesta non valida."] };
      await deleteStructure(admin, entity, id);
      revalidatePath(PATH);
      return { done: "Eliminato." };
    }
    if (entity === "building") {
      const order = optionalInt(data, "order");
      await saveBuilding(admin, { id, name: text(data, "name", 80), code: text(data, "code", 10), order: typeof order === "number" ? order : 0 });
    } else if (entity === "floor") {
      const level = optionalInt(data, "level");
      if (typeof level !== "number") return { errors: ["Livello non valido (0 = piano terra)."] };
      await saveFloor(admin, { id, buildingId: text(data, "buildingId", 40), level, label: text(data, "label", 60) });
    } else if (entity === "discipline") {
      await saveDiscipline(admin, { id, name: text(data, "name", 80), color: text(data, "color", 7) });
    } else {
      return { errors: ["Richiesta non valida."] };
    }
    revalidatePath(PATH);
    revalidatePath("/disponibilita");
    return { done: "Salvato." };
  } catch (error) {
    return actionFailure(error);
  }
}

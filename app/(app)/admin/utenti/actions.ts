"use server";

import { forbidden } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth/session";
import { BookingError } from "@/lib/booking/errors";
import type { ActionState } from "@/components/action-form";
import { createUser, importUsers, previewUsersImport, resetPassword, updateUser } from "@/lib/server/user-service";

const ROLES = ["TEACHER", "STAFF", "ADMIN"] as const;
type RoleValue = (typeof ROLES)[number];

export type UserFormState = ActionState & { password?: string; userId?: string };
export type ImportState = ActionState & {
  preview?: { toCreate: { line: number; username: string; displayName: string; role: RoleValue }[]; skipped: string[] };
  created?: { username: string; displayName: string; password: string }[];
};

const text = (data: FormData, key: string, max = 120) => String(data.get(key) ?? "").trim().slice(0, max);
const role = (data: FormData): RoleValue => ROLES.find((r) => r === data.get("role")) ?? "TEACHER";

function failure(error: unknown): ActionState {
  if (error instanceof BookingError) {
    if (error.code === "FORBIDDEN") forbidden();
    return { errors: error.messages };
  }
  throw error;
}

export async function createUserAction(_prev: UserFormState, data: FormData): Promise<UserFormState> {
  const admin = await requireRole("ADMIN");
  try {
    const result = await createUser(admin, {
      username: text(data, "username", 40),
      displayName: text(data, "displayName"),
      email: text(data, "email") || null,
      role: role(data),
    });
    revalidatePath("/admin/utenti");
    return { done: "Utente creato.", password: result.password, userId: result.id };
  } catch (error) {
    return failure(error);
  }
}

export async function updateUserAction(_prev: UserFormState, data: FormData): Promise<UserFormState> {
  const admin = await requireRole("ADMIN");
  const id = text(data, "id", 40);
  try {
    if (data.get("op") === "reset") {
      const { password } = await resetPassword(admin, id);
      return { done: "Password reimpostata.", password };
    }
    await updateUser(admin, id, {
      displayName: text(data, "displayName"),
      email: text(data, "email") || null,
      role: role(data),
      active: data.get("active") === "on",
    });
    revalidatePath("/admin/utenti");
    return { done: "Modifiche salvate." };
  } catch (error) {
    return failure(error);
  }
}

export async function importUsersAction(_prev: ImportState, data: FormData): Promise<ImportState> {
  const admin = await requireRole("ADMIN");
  const file = data.get("file");
  const csv = file instanceof File && file.size > 0 ? await file.text() : text(data, "csv", 500_000);
  if (!csv) return { errors: ["Scegli un file CSV oppure incolla il contenuto."] };
  if (csv.length > 500_000) return { errors: ["File troppo grande (massimo 500 KB)."] };
  try {
    if (data.get("confirm") !== "1") {
      const preview = await previewUsersImport(csv);
      if (preview.errors.length) return { errors: preview.errors.map((e) => `Riga ${e.line}: ${e.message}`) };
      return { preview: { toCreate: preview.toCreate, skipped: preview.skipped } };
    }
    const result = await importUsers(admin, csv);
    revalidatePath("/admin/utenti");
    return { done: `Utenti creati: ${result.created.length}; già presenti: ${result.skipped.length}.`, created: result.created };
  } catch (error) {
    return failure(error);
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { isIsoDate } from "@/lib/dates";
import { BookingError } from "@/lib/booking/errors";
import type { CsvError } from "@/lib/booking/timetable";
import {
  applyTimetableChange,
  parseTimetableImport,
  previewTimetableChange,
  type Cell,
  type TimetableChange,
  type TimetablePreview,
} from "@/lib/server/timetable-service";

export type TimetableFormState = {
  errors?: string[];
  csvErrors?: CsvError[];
  preview?: TimetablePreview;
  done?: string;
};

const MAX_CSV_BYTES = 2 * 1024 * 1024;

async function previewOrApply(
  change: TimetableChange,
  formData: FormData,
  source: "grid" | "import",
): Promise<TimetableFormState> {
  const user = await requireRole("STAFF");
  try {
    if (formData.get("confirm") !== "1") return { preview: await previewTimetableChange(user, change) };
    const result = await applyTimetableChange(user, change, {
      source,
      reason: String(formData.get("reason") ?? "").slice(0, 200),
    });
    revalidatePath("/orario");
    const parts = [
      `${result.created} ${result.created === 1 ? "lezione creata" : "lezioni create"}`,
      `${result.replaced} ${result.replaced === 1 ? "sostituita" : "sostituite"}`,
    ];
    if (result.cancelledBookings) parts.push(`${result.cancelledBookings} prenotazioni annullate`);
    if (result.newClasses.length) parts.push(`classi aggiunte: ${result.newClasses.join(", ")}`);
    return { done: `Orario aggiornato: ${parts.join(", ")}.` };
  } catch (error) {
    if (error instanceof BookingError) {
      if (error.code === "FORBIDDEN") forbidden();
      return { errors: error.messages };
    }
    throw error;
  }
}

/** Editor a griglia: assegna una lezione alle celle selezionate oppure le libera. */
export async function gridAction(_prev: TimetableFormState, formData: FormData): Promise<TimetableFormState> {
  await requireRole("STAFF");
  const roomId = String(formData.get("roomId") ?? "");
  const fromDate = String(formData.get("fromDate") ?? "");
  const op = formData.get("op") === "clear" ? "clear" : "assign";
  const cells: Cell[] = formData
    .getAll("cells")
    .map(String)
    .map((value) => {
      const [weekday, slotId] = value.split("|");
      return { roomId, weekday: Number(weekday), slotId };
    })
    .filter((c) => c.weekday >= 1 && c.weekday <= 6 && c.slotId);

  const errors: string[] = [];
  if (!roomId) errors.push("Aula mancante.");
  if (!isIsoDate(fromDate)) errors.push("Indica da quando vale la modifica.");
  if (cells.length === 0) errors.push("Seleziona almeno una cella della griglia.");
  const className = String(formData.get("className") ?? "").trim().slice(0, 60);
  const subject = String(formData.get("subject") ?? "").trim().slice(0, 60) || null;
  const teacherIds = formData.getAll("teacherIds").map(String).filter(Boolean);
  if (op === "assign" && teacherIds.length === 0) errors.push("Indica almeno un docente.");
  if (errors.length) return { errors };

  const classNames = className.split("+").map((n) => n.trim()).filter(Boolean);
  const lessons =
    op === "assign" ? cells.map((c) => ({ ...c, classNames, teacherIds: [...new Set(teacherIds)], subject })) : [];
  return previewOrApply({ fromDate, scope: { kind: "cells", cells }, lessons }, formData, "grid");
}

/** Import CSV: sostituisce tutto l'orario dalla data indicata. */
export async function importAction(_prev: TimetableFormState, formData: FormData): Promise<TimetableFormState> {
  await requireRole("STAFF");
  const fromDate = String(formData.get("fromDate") ?? "");
  if (!isIsoDate(fromDate)) return { errors: ["Indica da quando vale il nuovo orario."] };

  const file = formData.get("file");
  let text = String(formData.get("text") ?? "");
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_CSV_BYTES) return { errors: ["Il file supera i 2 MB."] };
    text = await file.text();
  }
  if (!text.trim()) return { errors: ["Carica un file CSV oppure incolla il contenuto."] };

  const parsed = await parseTimetableImport(text);
  if (parsed.errors.length) {
    return {
      csvErrors: parsed.errors,
      errors: ["Correggi le righe in errore e riprova: l'orario non è stato modificato."],
    };
  }
  if (parsed.lessons.length === 0) return { errors: ["Il file non contiene lezioni."] };
  return previewOrApply({ fromDate, scope: { kind: "all" }, lessons: parsed.lessons }, formData, "import");
}

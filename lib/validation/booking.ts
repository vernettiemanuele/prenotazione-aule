import { z } from "zod";
import { isIsoDate } from "@/lib/dates";

const isoDate = z.string().refine(isIsoDate, "Data non valida");

export const ROOM_TYPE_LABELS = {
  CLASSROOM: "Aula",
  LAB: "Laboratorio",
  GYM: "Palestra",
  MEETING_ROOM: "Sala riunioni / aula magna",
  OTHER: "Altro",
} as const;

/** Parametri della pagina di disponibilità (valori non validi → ignorati). */
export const availabilityParamsSchema = z.object({
  data: isoDate.optional().catch(undefined),
  ora: z.coerce.number().int().min(1).max(20).optional().catch(undefined),
  edificio: z.string().max(40).optional().catch(undefined),
  tipo: z.enum(["CLASSROOM", "LAB", "GYM", "MEETING_ROOM", "OTHER"]).optional().catch(undefined),
  capienza: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
  libere: z.literal("1").optional().catch(undefined),
  vista: z.enum(["elenco", "mappa"]).optional().catch(undefined),
  piano: z.string().max(40).optional().catch(undefined),
  aula: z.string().max(40).optional().catch(undefined),
  livello: z.enum(["stato", "discipline"]).optional().catch(undefined),
});

export const OTHER_CLASS = "altro";

export const newBookingSchema = z.object({
  roomId: z.string().min(1).max(40),
  date: isoDate,
  timeSlotIds: z.array(z.string().min(1).max(40)).min(1, "Seleziona almeno un'ora.").max(12),
  /** Id della classe, oppure OTHER_CLASS ("Altro / nessuna classe") con testo libero facoltativo. */
  classId: z.string().min(1, "Scegli la classe.").max(40),
  classNote: z.string().trim().max(60, "Massimo 60 caratteri.").optional(),
  purpose: z.string().trim().min(1, "Indica il motivo.").max(120, "Massimo 120 caratteri."),
  ownerId: z.string().max(40).optional(),
  /** "Ripeti ogni settimana" fino a endDate. */
  repeat: z.boolean(),
  endDate: isoDate.optional(),
  /** Seconda fase della ricorrente: conferma dopo il riepilogo. */
  confirm: z.boolean(),
}).refine((d) => !d.repeat || d.endDate, { message: "Indica fino a quando ripetere.", path: ["endDate"] });

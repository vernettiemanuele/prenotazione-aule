// Stato di un'aula in una data e fascia (SPEC §6.1). Funzione pura.
import type { BookingKind, BookingPolicy, BookingStatus, Role } from "@/lib/generated/prisma/enums";
import { canBookRoomWithPolicy } from "@/lib/auth/permissions";

export type RoomState = "free" | "lesson" | "busy" | "pending" | "off";

export type OccupyingBooking = { kind: BookingKind; status: BookingStatus };

export function roomState(input: {
  room: { bookable: boolean; active: boolean };
  /** Prenotazione ACTIVE o PENDING sullo slot, se c'è. */
  booking: OccupyingBooking | null;
  closed: boolean;
}): RoomState {
  if (!input.room.active || !input.room.bookable || input.closed) return "off";
  if (!input.booking) return "free";
  if (input.booking.kind === "LESSON") return "lesson";
  return input.booking.status === "PENDING" ? "pending" : "busy";
}

/** L'utente vede il pulsante "Prenota"? Solo su aule libere e, se riservate, solo staff e admin. */
export function canActorBook(state: RoomState, policy: BookingPolicy, role: Role): boolean {
  return state === "free" && canBookRoomWithPolicy(role, policy);
}

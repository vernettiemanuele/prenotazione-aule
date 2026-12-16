export type BookingErrorCode = "VALIDATION" | "CONFLICT" | "NOT_FOUND" | "FORBIDDEN" | "NOT_CANCELLABLE";

/** Errore di dominio con messaggi già pronti per l'utente (in italiano). */
export class BookingError extends Error {
  constructor(
    public readonly code: BookingErrorCode,
    public readonly messages: string[],
  ) {
    super(messages.join(" "));
    this.name = "BookingError";
  }
}

export function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

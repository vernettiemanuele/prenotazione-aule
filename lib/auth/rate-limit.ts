// Rate limiting del login (SPEC §7): 5 tentativi falliti in 15 minuti per username e per IP.
// La decisione è una funzione pura; il conteggio dei tentativi avviene su LoginAttempt (lib/auth/login.ts).

export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export type FailureCounts = {
  /** Tentativi falliti recenti per lo username. */
  byUsername: number;
  /** Tentativi falliti recenti per l'IP; null se l'IP non è noto (non si limita per IP). */
  byIp: number | null;
};

export function isLoginBlocked(counts: FailureCounts): boolean {
  return counts.byUsername >= MAX_FAILED_ATTEMPTS || (counts.byIp !== null && counts.byIp >= MAX_FAILED_ATTEMPTS);
}

export function attemptWindowStart(now: Date = new Date()): Date {
  return new Date(now.getTime() - ATTEMPT_WINDOW_MS);
}

/**
 * IP del client dalla catena di header impostata dal reverse proxy.
 * Si usa il primo indirizzo di X-Forwarded-For (impostato da Caddy), poi X-Real-IP.
 */
export function clientIpFromHeaders(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || null;
}

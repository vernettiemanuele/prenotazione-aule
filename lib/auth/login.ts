import "server-only";
import { prisma } from "@/lib/db";
import { writeAuditLog } from "@/lib/audit";
import { dummyPasswordHash, verifyPassword } from "./password";
import { attemptWindowStart, isLoginBlocked } from "./rate-limit";

export type LoginResult =
  | { ok: true; user: { id: string; displayName: string } }
  | { ok: false; reason: "invalid" | "blocked" };

/**
 * Verifica username e password applicando il rate limiting.
 * Ogni tentativo viene registrato in LoginAttempt; i fallimenti anche nell'AuditLog.
 */
export async function authenticateWithPassword(
  rawUsername: string,
  password: string,
  ip: string | null,
): Promise<LoginResult> {
  const username = rawUsername.trim().toLowerCase();
  const since = attemptWindowStart();

  const [byUsername, byIp] = await Promise.all([
    prisma.loginAttempt.count({ where: { username, success: false, createdAt: { gte: since } } }),
    ip ? prisma.loginAttempt.count({ where: { ip, success: false, createdAt: { gte: since } } }) : null,
  ]);

  if (isLoginBlocked({ byUsername, byIp })) {
    await writeAuditLog({ action: "LOGIN_BLOCKED", details: { username, ip } });
    return { ok: false, reason: "blocked" };
  }

  const user = await prisma.user.findUnique({ where: { username } });
  const canUsePassword = Boolean(user?.active && user.passwordHash);
  // Con utente inesistente si verifica comunque un hash, per non rivelarlo dai tempi di risposta.
  const passwordOk = await verifyPassword(
    canUsePassword ? user!.passwordHash! : await dummyPasswordHash(),
    password,
  );
  const success = canUsePassword && passwordOk;

  await prisma.loginAttempt.create({ data: { username, ip: ip ?? "sconosciuto", success } });

  if (!success) {
    await writeAuditLog({
      userId: user?.id ?? null,
      action: "LOGIN_FAILED",
      entityType: "User",
      entityId: user?.id,
      details: { username, ip, motivo: !user ? "utente inesistente" : !user.active ? "utente disattivato" : "password errata" },
    });
    return { ok: false, reason: "invalid" };
  }

  return { ok: true, user: { id: user!.id, displayName: user!.displayName } };
}

// Data Access Layer dell'autenticazione: unico punto da cui pagine e Server Actions
// ottengono l'utente corrente. L'utente viene riletto dal DB a ogni richiesta,
// così disattivazioni e cambi di ruolo hanno effetto immediato.
import "server-only";
import { cache } from "react";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import type { Role } from "@/lib/generated/prisma/enums";
import { hasRole } from "./permissions";

export type CurrentUser = {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  mustChangePassword: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, username: true, displayName: true, role: true, mustChangePassword: true, active: true },
  });
  if (!user || !user.active) return null;

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
});

/**
 * Utente autenticato oppure redirect al login.
 * Se deve cambiare password viene mandato alla pagina di cambio, salvo `allowPendingPasswordChange`.
 */
export async function requireUser(options: { allowPendingPasswordChange?: boolean } = {}): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !options.allowPendingPasswordChange) redirect("/cambio-password");
  return user;
}

/** Utente con almeno il ruolo indicato, altrimenti 403. */
export async function requireRole(minimum: Role): Promise<CurrentUser> {
  const user = await requireUser();
  if (!hasRole(user.role, minimum)) forbidden();
  return user;
}

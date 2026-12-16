import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { Alert } from "@/components/ui";
import { LogoutButton } from "@/components/logout-button";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "Cambio password" };

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPendingPasswordChange: true });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[28px] font-bold">Cambio password</h1>
      {user.mustChangePassword ? (
        <Alert kind="info">Ciao {user.displayName}: prima di continuare devi scegliere una nuova password.</Alert>
      ) : null}
      <ChangePasswordForm />
      <div className="flex items-center justify-between text-sm">
        {user.mustChangePassword ? (
          <span />
        ) : (
          <Link href="/disponibilita" className="font-semibold text-brand-700 hover:underline">
            Annulla
          </Link>
        )}
        <LogoutButton className="font-semibold text-brand-700 hover:underline" />
      </div>
    </div>
  );
}

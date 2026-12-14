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
    <>
      <h1 className="mb-4 text-xl font-semibold">Cambio password</h1>
      {user.mustChangePassword ? (
        <div className="mb-4">
          <Alert kind="info">
            Ciao {user.displayName}: prima di continuare devi scegliere una nuova password.
          </Alert>
        </div>
      ) : null}
      <ChangePasswordForm />
      <div className="mt-4 flex items-center justify-between text-sm">
        {user.mustChangePassword ? (
          <span />
        ) : (
          <Link href="/" className="text-blue-700 underline">
            Annulla
          </Link>
        )}
        <LogoutButton className="text-blue-700 underline" />
      </div>
    </>
  );
}

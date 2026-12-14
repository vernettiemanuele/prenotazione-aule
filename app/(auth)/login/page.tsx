import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Accesso" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { callbackUrl } = await searchParams;
  const target = safeRedirectPath(callbackUrl);

  if (await getCurrentUser()) redirect(target);

  return (
    <>
      <h1 className="mb-4 text-xl font-semibold">Prenotazione aule</h1>
      <LoginForm callbackUrl={target} />
      <p className="mt-4 text-sm text-slate-600">
        Non hai le credenziali o le hai dimenticate? Rivolgiti all&apos;amministratore del sistema.
      </p>
    </>
  );
}

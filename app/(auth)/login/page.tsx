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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-bold">Accedi</h1>
        <p className="mt-1.5 text-[15px] text-muted">Usa le credenziali ricevute dalla scuola.</p>
      </div>
      <LoginForm callbackUrl={target} />
      <p className="text-sm leading-relaxed text-muted">
        Credenziali dimenticate? Rivolgiti alla segreteria o all&apos;amministratore del sistema.
      </p>
    </div>
  );
}

"use server";

import { AuthError, CredentialsSignin } from "next-auth";
import { signIn } from "@/auth";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { loginSchema } from "@/lib/validation/auth";

export type LoginState = { error?: string; username?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  const username = String(formData.get("username") ?? "");
  if (!parsed.success) return { error: "Inserisci username e password.", username };

  try {
    await signIn("credentials", {
      username: parsed.data.username,
      password: parsed.data.password,
      redirectTo: safeRedirectPath(formData.get("callbackUrl")),
    });
  } catch (error) {
    // Il successo è un redirect (eccezione di Next): va rilanciato.
    if (error instanceof CredentialsSignin && error.code === "blocked") {
      return {
        error: "Troppi tentativi falliti. Riprova tra 15 minuti o rivolgiti all'amministratore.",
        username,
      };
    }
    if (error instanceof AuthError) {
      return { error: "Username o password non corretti.", username };
    }
    throw error;
  }
  return {};
}

"use client";

import { useActionState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/password-policy";
import { Alert, TextField, primaryButton } from "@/components/ui";
import { changePasswordAction, type ChangePasswordState } from "./actions";

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<ChangePasswordState, FormData>(changePasswordAction, {});

  return (
    <form action={formAction} className="space-y-4" noValidate>
      {state.error ? <Alert kind="error">{state.error}</Alert> : null}
      <TextField
        label="Password attuale"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        errors={state.fieldErrors?.currentPassword}
      />
      <TextField
        label="Nuova password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        minLength={MIN_PASSWORD_LENGTH}
        hint={`Almeno ${MIN_PASSWORD_LENGTH} caratteri.`}
        errors={state.fieldErrors?.newPassword}
      />
      <TextField
        label="Ripeti la nuova password"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        required
        errors={state.fieldErrors?.confirmPassword}
      />
      <button type="submit" className={`${primaryButton} w-full`} disabled={pending}>
        {pending ? "Salvataggio…" : "Cambia password"}
      </button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { createClassAction, type ClassFormState } from "./actions";

export function NewClassForm() {
  const [state, formAction, pending] = useActionState<ClassFormState, FormData>(createClassAction, {});
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      {state.errors?.length ? <Alert kind="error">{state.errors.join(" ")}</Alert> : null}
      {state.done ? <Alert kind="success">{state.done}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr_120px]">
        <TextField label="Nome" name="name" required maxLength={40} placeholder="Es. 3B INF" />
        <TextField label="Indirizzo (facoltativo)" name="track" maxLength={60} placeholder="Es. Informatica" />
        <TextField label="Anno" name="year" inputMode="numeric" maxLength={1} placeholder="1–5" />
      </div>
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? "Salvataggio…" : "Aggiungi classe"}
      </Button>
    </form>
  );
}

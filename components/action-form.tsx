"use client";

// Invio dei form con useActionState senza <form action>: React azzererebbe i campi dopo ogni
// risposta (vedi CLAUDE.md, convenzioni). Si usa onSubmit + startTransition.
import { startTransition, useActionState, type FormEvent } from "react";
import { Alert } from "./ui";

export type ActionState = { errors?: string[]; fieldErrors?: Record<string, string[]>; done?: string };

export function useManualSubmit<S extends ActionState>(action: (prev: S, data: FormData) => Promise<S>, initial: S) {
  const [state, formAction, pending] = useActionState(
    action as unknown as (prev: Awaited<S>, data: FormData) => Promise<Awaited<S>>,
    initial as Awaited<S>,
  );
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(data));
  };
  return { state, pending, onSubmit };
}

export function FormFeedback({ state }: { state: ActionState }) {
  if (state.errors?.length) {
    return (
      <Alert kind="error">
        {state.errors.map((e) => (
          <p key={e}>{e}</p>
        ))}
      </Alert>
    );
  }
  return state.done ? <Alert kind="success">{state.done}</Alert> : null;
}

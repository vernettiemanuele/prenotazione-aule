"use client";

import { startTransition, useActionState, useState } from "react";
import { Button, TextField } from "@/components/ui";
import { decideAction, type DecisionState } from "./actions";

/** Approva con un clic; il rifiuto chiede un motivo, visibile al docente. */
export function DecisionButtons({ requestKey, description }: { requestKey: string; description: string }) {
  const [rejecting, setRejecting] = useState(false);
  const [state, formAction, pending] = useActionState<DecisionState, FormData>(decideAction, {});

  return (
    <form
      className="flex w-full flex-col items-stretch gap-2 sm:w-72"
      noValidate
      aria-label={`Decisione su ${description}`}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(data));
      }}
    >
      <input type="hidden" name="key" value={requestKey} />
      {state.error ? (
        <p role="alert" className="text-[13px] font-medium text-danger-ink">
          {state.error}
        </p>
      ) : null}
      {rejecting ? (
        <>
          <TextField
            label="Motivo del rifiuto"
            name="reason"
            maxLength={200}
            required
            autoFocus
            hint="Sarà visibile al docente nello storico."
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setRejecting(false)} disabled={pending}>
              Indietro
            </Button>
            <Button type="submit" name="decision" value="reject" variant="danger" size="sm" disabled={pending}>
              {pending ? "Invio…" : "Conferma rifiuto"}
            </Button>
          </div>
        </>
      ) : (
        <div className="flex justify-end gap-2">
          <Button variant="danger-outline" size="sm" onClick={() => setRejecting(true)} disabled={pending} aria-label={`Rifiuta ${description}`}>
            Rifiuta
          </Button>
          <Button type="submit" name="decision" value="approve" size="sm" disabled={pending} aria-label={`Approva ${description}`}>
            {pending ? "Invio…" : "Approva"}
          </Button>
        </div>
      )}
    </form>
  );
}

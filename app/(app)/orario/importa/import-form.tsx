"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { importAction, type TimetableFormState } from "../actions";
import { TimetablePreviewPanel } from "../preview-panel";

export function ImportForm({ defaultDate, minDate, maxDate }: { defaultDate: string; minDate: string; maxDate: string }) {
  const [state, formAction, pending] = useActionState<TimetableFormState, FormData>(importAction, {});
  const [dismissed, setDismissed] = useState<TimetableFormState | null>(null);
  const preview = state.preview && dismissed !== state ? state.preview : null;

  return (
    <form
      className="flex flex-col gap-5"
      noValidate
      onChange={(e) => {
        // Il motivo si scrive dentro l'anteprima: non deve chiuderla.
        if (preview && (e.target as unknown as HTMLInputElement).name !== "reason") setDismissed(state);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(data));
      }}
    >
      {state.done ? <Alert kind="success">{state.done}</Alert> : null}
      {state.errors?.length ? (
        <Alert kind="error">
          {state.errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </Alert>
      ) : null}
      {state.csvErrors?.length ? (
        <section aria-labelledby="righe-errore" className="rounded-md border border-danger-line bg-white p-4">
          <h2 id="righe-errore" className="text-sm font-semibold text-danger-ink">
            {state.csvErrors.length === 1 ? "1 riga in errore" : `${state.csvErrors.length} righe in errore`}
          </h2>
          <ul className="mt-2 max-h-72 list-disc overflow-y-auto pl-5 text-sm text-ink-soft">
            {state.csvErrors.map((e) => (
              <li key={e.line}>
                Riga {e.line}: {e.message}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor="file" className="text-[13px] font-semibold text-ink-soft">
          File CSV
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".csv,text/csv,text/plain"
          className="text-sm file:mr-3 file:h-10 file:rounded-md file:border file:border-control file:bg-white file:px-4 file:text-sm file:font-medium"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="text" className="text-[13px] font-semibold text-ink-soft">
          Oppure incolla il contenuto
        </label>
        <textarea
          id="text"
          name="text"
          rows={6}
          placeholder={"aula;giorno;fascia;classe;docente\n01SI;lun;1;4A INF;m.rossi"}
          className="rounded-md border border-control bg-white px-3 py-2 font-mono text-sm"
        />
      </div>
      <TextField
        label="Il nuovo orario vale dal"
        name="fromDate"
        type="date"
        defaultValue={defaultDate}
        min={minDate}
        max={maxDate}
        hint="Dal giorno indicato l'orario attuale viene sostituito per intero; le lezioni precedenti restano."
      />

      {preview ? (
        <TimetablePreviewPanel
          preview={preview}
          pending={pending}
          onCancel={() => setDismissed(state)}
          confirmLabel="Conferma l'importazione"
        />
      ) : (
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Verifica in corso…" : "Verifica il file"}
        </Button>
      )}
    </form>
  );
}

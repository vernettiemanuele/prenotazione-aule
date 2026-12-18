"use client";

// Form di una modifica di configurazione che può toccare prenotazioni esistenti (SPEC §6.8):
// al primo invio il server risponde con l'anteprima delle prenotazioni coinvolte; la modifica
// si salva solo confermando, con un motivo visibile ai docenti.
import { useId, useState, type ReactNode } from "react";
import { FormFeedback, useManualSubmit, type ActionState } from "./action-form";
import { Button, TextField } from "./ui";
import { formatDateIt } from "@/lib/dates";
import type { ImpactRow } from "@/lib/server/config-change";

export type ConfigChangeState = ActionState & { impact?: ImpactRow[] };

const MAX_LISTED = 30;

export function ConfigChangeForm({
  action,
  children,
  submitLabel,
  defaultReason,
  className = "flex flex-col gap-4",
  submitVariant = "primary",
}: {
  action: (prev: ConfigChangeState, data: FormData) => Promise<ConfigChangeState>;
  children: ReactNode;
  submitLabel: string;
  defaultReason?: string;
  className?: string;
  submitVariant?: "primary" | "secondary" | "danger-outline";
}) {
  const uid = useId();
  const { state, pending, onSubmit } = useManualSubmit<ConfigChangeState>(action, {});
  const [dismissed, setDismissed] = useState<ConfigChangeState | null>(null);
  const impact = state.impact && dismissed !== state ? state.impact : null;

  return (
    <form
      onSubmit={onSubmit}
      // Cambiare un campo (non il motivo) invalida l'anteprima: va ricalcolata.
      onChange={(e) => {
        if (impact && (e.target as unknown as HTMLInputElement).name !== "reason") setDismissed(state);
      }}
      noValidate
      className={className}
    >
      <FormFeedback state={impact ? {} : state} />
      {children}
      {impact ? (
        <section aria-labelledby={`${uid}-anteprima`} className="flex flex-col gap-3 rounded-md border border-pending-line bg-pending-bg p-4">
          <h3 id={`${uid}-anteprima`} className="font-bold text-pending-ink">
            {impact.length === 1 ? "1 prenotazione coinvolta" : `${impact.length} prenotazioni coinvolte`}: verranno annullate
          </h3>
          <ul className="list-disc pl-5 text-sm text-ink-soft">
            {impact.slice(0, MAX_LISTED).map((r) => (
              <li key={r.id}>
                {formatDateIt(r.date)}, {r.slotLabel}, {r.roomCode} — {r.description}
              </li>
            ))}
            {impact.length > MAX_LISTED ? <li>…e altre {impact.length - MAX_LISTED}</li> : null}
          </ul>
          <FormFeedback state={{ errors: state.errors }} />
          <TextField
            label="Motivo dell'annullamento"
            name="reason"
            id={`${uid}-reason`}
            maxLength={200}
            required
            defaultValue={defaultReason}
            hint="Sarà visibile ai docenti nello storico delle prenotazioni."
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="confirm" value="1" variant="danger" disabled={pending}>
              {pending ? "Salvataggio…" : "Conferma e annulla le prenotazioni"}
            </Button>
            <Button variant="secondary" onClick={() => setDismissed(state)} disabled={pending}>
              Annulla
            </Button>
          </div>
        </section>
      ) : (
        <div>
          <Button type="submit" variant={submitVariant} disabled={pending}>
            {pending ? "Verifica…" : submitLabel}
          </Button>
        </div>
      )}
    </form>
  );
}

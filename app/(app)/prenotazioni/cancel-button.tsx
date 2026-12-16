"use client";

import { useActionState, useState } from "react";
import { Button, buttonClass } from "@/components/ui";
import { cancelBookingAction, type CancelState } from "./actions";

/**
 * Annullamento in due passi: pulsante → conferma esplicita.
 * `fields` sono i campi nascosti (key, oppure seriesId + mode + date).
 */
export function CancelButton({
  fields,
  label = "Annulla",
  accessibleLabel,
  question,
  variant = "danger-outline",
}: {
  fields: Record<string, string>;
  label?: string;
  accessibleLabel: string;
  question: string;
  variant?: "danger-outline" | "ghost";
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState<CancelState, FormData>(cancelBookingAction, {});

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        aria-label={accessibleLabel}
        className={variant === "ghost" ? "text-sm text-danger-ink underline underline-offset-2 hover:no-underline" : buttonClass("danger-outline", "sm")}
      >
        {label}
      </button>
    );
  }

  return (
    <form action={formAction} className="flex flex-col items-end gap-2" role="group" aria-label="Conferma annullamento">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p className="text-right text-[13px] text-ink-soft">{question}</p>
      {state.error ? (
        <p role="alert" className="text-right text-[13px] font-medium text-danger-ink">
          {state.error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={() => setConfirming(false)} disabled={pending}>
          No, tieni
        </Button>
        <Button type="submit" variant="danger" size="sm" disabled={pending} autoFocus>
          {pending ? "Annullamento…" : "Sì, annulla"}
        </Button>
      </div>
    </form>
  );
}

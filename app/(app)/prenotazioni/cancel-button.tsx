"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui";
import { cancelBookingAction, type CancelState } from "./actions";

/** Annullamento in due passi: "Annulla" → conferma esplicita. */
export function CancelButton({ bookingKey, description }: { bookingKey: string; description: string }) {
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState<CancelState, FormData>(cancelBookingAction, {});

  if (!confirming) {
    return (
      <Button variant="danger-outline" size="sm" onClick={() => setConfirming(true)} aria-label={`Annulla ${description}`}>
        Annulla
      </Button>
    );
  }

  return (
    <form action={formAction} className="flex flex-col items-end gap-2" role="group" aria-label="Conferma annullamento">
      <input type="hidden" name="key" value={bookingKey} />
      <p className="text-right text-[13px] text-ink-soft">Annullare {description}?</p>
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

"use client";

import { useManualSubmit, type ActionState } from "@/components/action-form";
import { Button } from "@/components/ui";
import { adminCancelAction } from "./actions";

export function AdminCancelForm({ id, label }: { id: string; label: string }) {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(adminCancelAction, {});
  if (state.done) return <span className="text-[13px] text-free-ink">{state.done}</span>;
  return (
    <details className="text-left">
      <summary className="cursor-pointer text-[13px] font-semibold text-danger-ink">Annulla…</summary>
      <form onSubmit={onSubmit} className="mt-2 flex flex-col gap-1.5">
        <input type="hidden" name="id" value={id} />
        <label className="text-[13px] text-ink-soft">
          Motivo (visibile al docente)
          <input name="reason" required maxLength={200} aria-label={`Motivo dell'annullamento: ${label}`} className="mt-1 block h-9 w-56 rounded-md border border-control bg-white px-2 text-sm text-ink" />
        </label>
        <Button type="submit" size="sm" variant="danger" disabled={pending}>
          Conferma
        </Button>
        {state.errors ? <span className="text-[13px] text-danger-ink">{state.errors[0]}</span> : null}
      </form>
    </details>
  );
}

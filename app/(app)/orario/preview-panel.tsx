"use client";

import { Button, TextField } from "@/components/ui";
import { formatDateIt } from "@/lib/dates";
import type { TimetablePreview } from "@/lib/server/timetable-service";

const MAX_LISTED = 40;

/** Anteprima di una modifica dell'orario con conferma (e motivo, se ci sono prenotazioni da annullare). */
export function TimetablePreviewPanel({
  preview,
  pending,
  onCancel,
  confirmLabel,
}: {
  preview: TimetablePreview;
  pending: boolean;
  onCancel: () => void;
  confirmLabel: string;
}) {
  const conflicts = preview.conflicts;
  return (
    <section aria-labelledby="anteprima-orario" className="flex flex-col gap-3 rounded-md border border-brand-100 bg-brand-50 p-4">
      <h2 id="anteprima-orario" className="font-bold">
        Anteprima — dal {formatDateIt(preview.fromDate)}
      </h2>
      <ul className="list-disc pl-5 text-sm text-ink-soft">
        <li>
          {preview.created === 1 ? "1 lezione settimanale" : `${preview.created} lezioni settimanali`} da creare (
          {preview.occurrences} ore in calendario)
        </li>
        <li>{preview.replaced === 1 ? "1 lezione esistente sostituita" : `${preview.replaced} lezioni esistenti sostituite`}</li>
        {preview.newClasses.length ? <li>Classi nuove: {preview.newClasses.join(", ")}</li> : null}
      </ul>

      {conflicts.length ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-danger-ink">
            {conflicts.length === 1 ? "1 prenotazione in conflitto" : `${conflicts.length} prenotazioni in conflitto`}: verranno
            annullate
          </h3>
          <ul className="list-disc pl-5 text-sm text-ink-soft">
            {conflicts.slice(0, MAX_LISTED).map((c) => (
              <li key={c.id}>
                {formatDateIt(c.date)}, {c.slotLabel}, {c.roomCode} — {c.description}
              </li>
            ))}
            {conflicts.length > MAX_LISTED ? <li>…e altre {conflicts.length - MAX_LISTED}</li> : null}
          </ul>
          <TextField
            label="Motivo dell'annullamento"
            name="reason"
            maxLength={200}
            required
            placeholder="Es. Nuovo orario delle lezioni"
            hint="Sarà visibile ai docenti nello storico delle prenotazioni."
          />
        </div>
      ) : (
        <p className="text-sm text-ink-soft">Nessuna prenotazione in conflitto.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="confirm" value="1" disabled={pending}>
          {pending ? "Salvataggio…" : confirmLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={pending}>
          Modifica
        </Button>
      </div>
    </section>
  );
}

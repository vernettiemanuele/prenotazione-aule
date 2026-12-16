"use client";

import { startTransition, useActionState, useState } from "react";
import { Alert, Button, SelectField, TextField } from "@/components/ui";
import { formatDateIt } from "@/lib/dates";
import { WEEKDAY_SHORT } from "@/lib/booking/timetable";
import { gridAction, type TimetableFormState } from "./actions";
import { TimetablePreviewPanel } from "./preview-panel";

type Slot = { id: string; label: string; startTime: string; endTime: string; daysOfWeek: number[] };
type Cell = { className: string | null; subject: string | null; teacherName: string; startDate: string };

type Props = {
  roomId: string;
  roomName: string;
  fromDate: string;
  weekdays: number[];
  slots: Slot[];
  /** Chiave "giorno|idFascia". */
  cells: Record<string, Cell>;
  classes: string[];
  teachers: { id: string; displayName: string }[];
};

export function TimetableEditor(props: Props) {
  const [state, formAction, pending] = useActionState<TimetableFormState, FormData>(gridAction, {});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [op, setOp] = useState<"assign" | "clear">("assign");
  const [dismissed, setDismissed] = useState<TimetableFormState | null>(null);
  const [handled, setHandled] = useState<TimetableFormState | null>(null);

  // Dopo un salvataggio riuscito si azzera la selezione (una sola volta per risposta).
  if (state.done && handled !== state) {
    setHandled(state);
    setSelected(new Set());
  }
  const preview = state.preview && dismissed !== state ? state.preview : null;

  function toggle(key: string) {
    if (preview) setDismissed(state);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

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
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        if (submitter?.name === "op") setOp(submitter.value as "assign" | "clear");
        const data = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(data));
      }}
    >
      <input type="hidden" name="roomId" value={props.roomId} />
      <input type="hidden" name="fromDate" value={props.fromDate} />
      {[...selected].map((key) => (
        <input key={key} type="hidden" name="cells" value={key} />
      ))}

      {state.done && !preview ? <Alert kind="success">{state.done}</Alert> : null}
      {state.errors?.length ? (
        <Alert kind="error">
          {state.errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </Alert>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
          <caption className="sr-only">
            Orario settimanale di {props.roomName}: seleziona le celle da modificare
          </caption>
          <thead>
            <tr className="bg-subtle text-[13px] text-ink-soft">
              <th scope="col" className="w-28 border-b border-line px-3 py-2.5 text-left font-semibold">
                Ora
              </th>
              {props.weekdays.map((d) => (
                <th key={d} scope="col" className="border-b border-l border-line px-3 py-2.5 text-left font-semibold">
                  {WEEKDAY_SHORT[d - 1]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.slots.map((slot) => (
              <tr key={slot.id} className="[&:last-child>*]:border-b-0">
                <th scope="row" className="border-b border-line-soft px-3 py-2 text-left align-top font-normal">
                  <span className="block font-semibold">{slot.label}</span>
                  <span className="text-[12px] text-muted">
                    {slot.startTime}–{slot.endTime}
                  </span>
                </th>
                {props.weekdays.map((d) => {
                  const key = `${d}|${slot.id}`;
                  if (!slot.daysOfWeek.includes(d)) {
                    return (
                      <td key={key} className="border-b border-l border-line-soft bg-subtle px-3 py-2 text-muted">
                        <span aria-label="Ora non prevista">—</span>
                      </td>
                    );
                  }
                  const cell = props.cells[key];
                  const isSelected = selected.has(key);
                  return (
                    <td key={key} className="border-b border-l border-line-soft p-1">
                      <label
                        className={`flex h-full min-h-14 cursor-pointer flex-col justify-center rounded-md border px-2 py-1.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-brand-700 ${
                          isSelected
                            ? "border-2 border-brand-700 bg-brand-50"
                            : cell
                              ? "border-lesson-line bg-lesson-bg hover:brightness-95"
                              : "border-transparent hover:border-line hover:bg-subtle"
                        }`}
                      >
                        <input type="checkbox" checked={isSelected} onChange={() => toggle(key)} className="sr-only" />
                        <span className="sr-only">
                          {WEEKDAY_SHORT[d - 1]}, {slot.label}:{" "}
                        </span>
                        {cell ? (
                          <>
                            <span className="font-semibold text-lesson-ink">{cell.className ?? cell.subject ?? "Lezione"}</span>
                            {cell.className && cell.subject ? (
                              <span className="text-[12px] text-lesson-ink">{cell.subject}</span>
                            ) : null}
                            <span className="text-[12px] text-ink-soft">{cell.teacherName}</span>
                            {cell.startDate > props.fromDate ? (
                              <span className="text-[11px] text-muted">dal {formatDateIt(cell.startDate)}</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-muted">Libera</span>
                        )}
                      </label>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-4 rounded-lg border border-line bg-white p-4">
        <p className="text-sm text-ink-soft" aria-live="polite">
          {selected.size === 0
            ? "Seleziona una o più celle della griglia."
            : selected.size === 1
              ? "1 cella selezionata."
              : `${selected.size} celle selezionate.`}{" "}
          Le modifiche valgono dal {formatDateIt(props.fromDate)} fino all&apos;ultimo giorno di lezione.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Classe"
            name="className"
            list="elenco-classi"
            maxLength={60}
            placeholder="Es. 4A INF"
            hint="Classi abbinate: «1A INF + 1A ROB». Vuoto per attività senza classe. Le classi nuove vengono create."
          />
          <datalist id="elenco-classi">
            {props.classes.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <TextField label="Materia (facoltativa)" name="subject" maxLength={60} placeholder="Es. Informatica" />
          <SelectField label="Docente" name="teacherIds" defaultValue="">
            <option value="">Scegli il docente…</option>
            {props.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.displayName}
              </option>
            ))}
          </SelectField>
          <SelectField label="In compresenza (facoltativo)" name="teacherIds" defaultValue="">
            <option value="">Nessuno</option>
            {props.teachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.displayName}
              </option>
            ))}
          </SelectField>
        </div>

        {preview ? (
          <>
            <input type="hidden" name="op" value={op} />
            <TimetablePreviewPanel
              preview={preview}
              pending={pending}
              onCancel={() => setDismissed(state)}
              confirmLabel={op === "clear" ? "Conferma: libera le celle" : "Conferma: assegna la lezione"}
            />
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" name="op" value="assign" disabled={pending || selected.size === 0}>
              Assegna lezione
            </Button>
            <Button type="submit" name="op" value="clear" variant="secondary" disabled={pending || selected.size === 0}>
              Libera celle
            </Button>
          </div>
        )}
      </div>
    </form>
  );
}

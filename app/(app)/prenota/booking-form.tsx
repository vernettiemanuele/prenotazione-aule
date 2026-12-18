"use client";

import { startTransition, useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, SelectField, TextField } from "@/components/ui";
import { formatDateIt } from "@/lib/dates";
import { isoWeekday, capitalize } from "@/lib/booking/calendar";
import { weeklyLabel } from "@/lib/booking/series";
import { OTHER_CLASS } from "@/lib/validation/booking";
import { createBookingAction, type BookingFormState } from "./actions";

export type SlotOption = {
  id: string;
  order: number;
  label: string;
  startTime: string;
  /** Motivo per cui non si può scegliere (occupata, lezione, già iniziata); null se libera. */
  unavailable: string | null;
};

type Props = {
  roomId: string;
  date: string;
  minDate: string;
  maxDate: string;
  slots: SlotOption[];
  preselectedOrder: number | null;
  classes: { id: string; name: string }[];
  /** Solo per staff e admin. */
  owners: { id: string; displayName: string }[] | null;
  currentUserId: string;
  requiresApproval: boolean;
  disabledReason: string | null;
  /** Fine predefinita e massima delle ripetizioni (ultimo giorno di lezione, fine anno scolastico). */
  lastLessonDay: string;
  schoolYearEnd: string;
};

function shortLabel(label: string) {
  return label.replace(/\s*ora$/, "");
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function BookingForm(props: Props) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<BookingFormState, FormData>(createBookingAction, {});

  const initialSelection = useMemo(() => {
    const pre = props.slots.find((s) => s.order === props.preselectedOrder && !s.unavailable);
    return pre ? [pre.id] : [];
  }, [props.slots, props.preselectedOrder]);
  const [selected, setSelected] = useState<string[]>(state.values?.timeSlotIds ?? initialSelection);
  const [classId, setClassId] = useState(state.values?.classId ?? "");
  const [repeat, setRepeat] = useState(false);
  // Il riepilogo vale per i dati con cui è stato calcolato: qualsiasi modifica lo nasconde.
  const [dismissedPreview, setDismissedPreview] = useState<BookingFormState["preview"]>(undefined);
  const preview = state.preview && state.preview !== dismissedPreview ? state.preview : null;

  const chosen = props.slots.filter((s) => selected.includes(s.id)).sort((a, b) => a.order - b.order);
  const positions = chosen.map((s) => props.slots.findIndex((x) => x.id === s.id));
  const consecutive = positions.every((p, i) => i === 0 || p === positions[i - 1] + 1);

  const verb = props.requiresApproval ? "Richiedi" : "Prenota";
  const range =
    chosen.length === 0
      ? ""
      : chosen.length === 1
        ? chosen[0].label
        : `${shortLabel(chosen[0].label)}–${shortLabel(chosen[chosen.length - 1].label)} ora`;
  const submitLabel = repeat ? "Verifica le date" : chosen.length ? `${verb} ${range}` : verb;

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  }

  return (
    <form
      // Invio manuale: l'azione con `action={...}` azzererebbe il form dopo ogni risposta
      // (anche i campi controllati come classe e "Ripeti"), mentre il riepilogo va confermato
      // con gli stessi dati.
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        const data = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(data));
      }}
      className="flex flex-col gap-5"
      noValidate
      onChange={() => {
        if (preview) setDismissedPreview(preview);
      }}
    >
      {state.errors?.length ? (
        <Alert kind="error">
          {state.errors.map((e) => (
            <p key={e}>{e}</p>
          ))}
        </Alert>
      ) : null}
      <input type="hidden" name="roomId" value={props.roomId} />
      <input type="hidden" name="date" value={props.date} />

      <TextField
        label="Data"
        name="dateSelector"
        type="date"
        value={props.date}
        min={props.minDate}
        max={props.maxDate}
        onChange={(e) => {
          if (e.target.value) router.replace(`/prenota?aula=${props.roomId}&data=${e.target.value}`, { scroll: false });
        }}
      />

      {props.disabledReason ? (
        <Alert kind="warning">{props.disabledReason}</Alert>
      ) : (
        <fieldset className="flex flex-col gap-1.5" aria-describedby="ore-aiuto">
          <legend className="mb-1.5 text-[13px] font-semibold text-ink-soft">Ore</legend>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {props.slots.map((slot) => {
              const isSelected = selected.includes(slot.id);
              const disabled = Boolean(slot.unavailable);
              return (
                <label
                  key={slot.id}
                  className={`flex h-14 cursor-pointer flex-col items-center justify-center rounded-md border text-[13px] leading-tight has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-700 ${
                    disabled
                      ? "cursor-not-allowed border-line bg-subtle text-muted"
                      : isSelected
                        ? "border-2 border-brand-700 bg-brand-700 text-white"
                        : "border-control bg-white text-ink hover:bg-subtle"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="timeSlotIds"
                    value={slot.id}
                    checked={isSelected}
                    disabled={disabled}
                    onChange={() => toggle(slot.id)}
                    className="sr-only"
                  />
                  <strong className="text-[15px]">
                    {shortLabel(slot.label)}
                    <span className="sr-only"> ora,</span>
                  </strong>
                  <span>{slot.unavailable ?? slot.startTime}</span>
                </label>
              );
            })}
          </div>
          <p id="ore-aiuto" className={`text-[13px] ${consecutive ? "text-muted" : "font-medium text-danger-ink"}`}>
            {consecutive ? "Puoi scegliere più ore, purché consecutive." : "Le ore scelte devono essere consecutive."}
          </p>
          {state.fieldErrors?.timeSlotIds ? (
            <p className="text-[13px] font-medium text-danger-ink">{state.fieldErrors.timeSlotIds.join(" ")}</p>
          ) : null}
        </fieldset>
      )}

      <div className="flex flex-col gap-3 rounded-md border border-line-soft bg-subtle p-3.5">
        <label className="flex items-center gap-2.5 text-[15px] font-medium">
          <input
            type="checkbox"
            name="repeat"
            value="1"
            checked={repeat}
            onChange={(e) => setRepeat(e.target.checked)}
            className="size-[18px]"
          />
          Ripeti ogni settimana
        </label>
        {repeat ? (
          <div className="flex flex-wrap items-start gap-4">
            <p className="pt-8 text-sm text-ink-soft">
              {capitalize(weeklyLabel(isoWeekday(props.date)))}, dal{" "}
              {formatDateIt(props.date)}
            </p>
            <TextField
              label="Fino al"
              name="endDate"
              type="date"
              defaultValue={state.values?.endDate ?? props.lastLessonDay}
              min={props.date}
              max={props.schoolYearEnd}
              errors={state.fieldErrors?.endDate}
              hint="Le date di chiusura vengono saltate."
            />
          </div>
        ) : null}
      </div>

      {props.owners ? (
        <SelectField label="Per conto di" name="ownerId" defaultValue={state.values?.ownerId ?? props.currentUserId}>
          {props.owners.map((o) => (
            <option key={o.id} value={o.id}>
              {o.id === props.currentUserId ? `${o.displayName} (io)` : o.displayName}
            </option>
          ))}
        </SelectField>
      ) : null}

      <SelectField
        label="Classe"
        name="classId"
        value={classId}
        onChange={(e) => setClassId(e.target.value)}
        errors={state.fieldErrors?.classId}
        required
      >
        <option value="" disabled>
          Scegli la classe…
        </option>
        {props.classes.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        <option value={OTHER_CLASS}>Altro / nessuna classe</option>
      </SelectField>

      {classId === OTHER_CLASS ? (
        <TextField
          label="Per chi (facoltativo)"
          name="classNote"
          maxLength={60}
          placeholder="Es. riunione di dipartimento, corso di recupero"
          defaultValue={state.values?.classNote}
          errors={state.fieldErrors?.classNote}
        />
      ) : null}

      <TextField
        label="Motivo"
        name="purpose"
        maxLength={120}
        required
        placeholder="Es. esercitazione, verifica, lavoro di gruppo"
        hint="Sarà visibile agli altri docenti."
        defaultValue={state.values?.purpose}
        errors={state.fieldErrors?.purpose}
      />

      {props.requiresApproval ? (
        <Alert kind="info">Quest&apos;aula richiede l&apos;approvazione della segreteria: la richiesta resterà in attesa.</Alert>
      ) : null}

      {preview && repeat ? (
        <section aria-labelledby="riepilogo" className="flex flex-col gap-3 rounded-md border border-brand-100 bg-brand-50 p-4">
          <h2 id="riepilogo" className="font-bold">
            {plural(preview.total, "occorrenza", "occorrenze")}, {plural(preview.free.length, "libera", "libere")},{" "}
            {preview.conflicts.length} in conflitto
          </h2>
          <p className="text-sm text-ink-soft">
            {capitalize(weeklyLabel(preview.weekday))}, {range}, dal{" "}
            {formatDateIt(preview.startDate)} al {formatDateIt(preview.endDate)}.
          </p>
          {preview.conflicts.length ? (
            <div>
              <h3 className="text-sm font-semibold">Date in conflitto (non verranno prenotate)</h3>
              <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                {preview.conflicts.map((c) => (
                  <li key={c.date}>
                    {formatDateIt(c.date)} — {c.description}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.skipped.length ? (
            <div>
              <h3 className="text-sm font-semibold">Date saltate</h3>
              <ul className="mt-1 list-disc pl-5 text-sm text-ink-soft">
                {preview.skipped.map((s) => (
                  <li key={s.date}>
                    {formatDateIt(s.date)} — {s.reason}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {preview.pendingReason === "WEEKLY_LIMIT" ? (
            <p className="text-sm text-ink-soft">
              Superato il limite settimanale di ore per questo tipo di aula
              {preview.overLimitWeeks.length > 0
                ? ` (${plural(preview.overLimitWeeks.length, "settimana", "settimane")}, dalla settimana del ${formatDateIt(preview.overLimitWeeks[0])})`
                : ""}
              : la serie resterà in attesa di approvazione.
            </p>
          ) : preview.status === "PENDING" ? (
            <p className="text-sm text-ink-soft">La serie resterà in attesa di approvazione.</p>
          ) : null}
          {preview.free.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="confirm" value="1" disabled={pending}>
                {pending
                  ? "Creazione in corso…"
                  : preview.conflicts.length
                    ? `Crea solo le ${plural(preview.free.length, "data libera", "date libere")}`
                    : `${verb} ${plural(preview.free.length, "data", "date")}`}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setDismissedPreview(preview)} disabled={pending}>
                Modifica
              </Button>
            </div>
          ) : (
            <p className="text-sm font-medium text-danger-ink">Nessuna data libera: scegli un&apos;altra aula o altre ore.</p>
          )}
        </section>
      ) : (
        <Button
          type="submit"
          size="lg"
          disabled={pending || Boolean(props.disabledReason) || chosen.length === 0 || !consecutive}
        >
          {pending ? "Invio in corso…" : submitLabel}
        </Button>
      )}
    </form>
  );
}

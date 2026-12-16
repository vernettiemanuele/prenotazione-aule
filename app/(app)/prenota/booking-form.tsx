"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, SelectField, TextField } from "@/components/ui";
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
};

function shortLabel(label: string) {
  return label.replace(/\s*ora$/, "");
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

  const chosen = props.slots.filter((s) => selected.includes(s.id)).sort((a, b) => a.order - b.order);
  const positions = chosen.map((s) => props.slots.findIndex((x) => x.id === s.id));
  const consecutive = positions.every((p, i) => i === 0 || p === positions[i - 1] + 1);

  const verb = props.requiresApproval ? "Richiedi" : "Prenota";
  const submitLabel =
    chosen.length === 0
      ? verb
      : chosen.length === 1
        ? `${verb} ${chosen[0].label}`
        : `${verb} ${shortLabel(chosen[0].label)}–${shortLabel(chosen[chosen.length - 1].label)} ora`;

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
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

      <Button
        type="submit"
        size="lg"
        disabled={pending || Boolean(props.disabledReason) || chosen.length === 0 || !consecutive}
      >
        {pending ? "Invio in corso…" : submitLabel}
      </Button>
    </form>
  );
}

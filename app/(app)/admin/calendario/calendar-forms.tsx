"use client";

import { FormFeedback, useManualSubmit, type ActionState } from "@/components/action-form";
import { ConfigChangeForm } from "@/components/config-change-form";
import { Button, TextField } from "@/components/ui";
import {
  createClosureAction,
  createSlotAction,
  deactivateSlotAction,
  deleteClosureAction,
  limitsAction,
  settingsAction,
  updateSlotAction,
} from "./actions";

const DAYS = [
  [1, "Lun"],
  [2, "Mar"],
  [3, "Mer"],
  [4, "Gio"],
  [5, "Ven"],
  [6, "Sab"],
] as const;

function DaysField({ selected, idPrefix }: { selected: number[]; idPrefix: string }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-[13px] font-semibold text-ink-soft">Giorni</legend>
      <div className="flex flex-wrap gap-3">
        {DAYS.map(([value, label]) => (
          <label key={value} htmlFor={`${idPrefix}-d${value}`} className="flex items-center gap-1.5 text-sm">
            <input id={`${idPrefix}-d${value}`} type="checkbox" name="days" value={value} defaultChecked={selected.includes(value)} className="size-4" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SettingsForm({ settings }: { settings: { schoolYearStart: string; lastLessonDay: string; schoolYearEnd: string; singleBookingWindowDays: number } }) {
  return (
    <ConfigChangeForm action={settingsAction} submitLabel="Salva impostazioni" defaultReason="Fine dell'anno scolastico anticipata">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <TextField label="Inizio delle lezioni" name="schoolYearStart" type="date" defaultValue={settings.schoolYearStart} required />
        <TextField
          label="Ultimo giorno di lezione"
          name="lastLessonDay"
          type="date"
          defaultValue={settings.lastLessonDay}
          required
          hint="Fine predefinita di ricorrenze e orario."
        />
        <TextField
          label="Fine anno scolastico"
          name="schoolYearEnd"
          type="date"
          defaultValue={settings.schoolYearEnd}
          required
          hint="Nessuna prenotazione oltre questa data."
        />
        <TextField
          label="Prenotazioni singole: giorni di anticipo"
          name="singleBookingWindowDays"
          type="number"
          min={1}
          max={366}
          defaultValue={settings.singleBookingWindowDays}
          required
        />
      </div>
    </ConfigChangeForm>
  );
}

export function SlotEditForm({
  slot,
}: {
  slot: { id: string; label: string; startTime: string; endTime: string; daysOfWeek: number[]; validUntil: string | null };
}) {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(updateSlotAction, {});
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="id" value={slot.id} />
      <FormFeedback state={state} />
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField id={`${slot.id}-label`} label="Nome" name="label" defaultValue={slot.label} required />
        <TextField id={`${slot.id}-start`} label="Inizio" name="startTime" type="time" defaultValue={slot.startTime} required />
        <TextField id={`${slot.id}-end`} label="Fine" name="endTime" type="time" defaultValue={slot.endTime} required />
      </div>
      <DaysField selected={slot.daysOfWeek} idPrefix={slot.id} />
      <p className="text-[13px] text-muted">Orari e giorni si possono cambiare solo se la fascia non ha prenotazioni o lezioni future.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="op" value="save" disabled={pending}>
          Salva
        </Button>
        {slot.validUntil ? (
          <Button type="submit" name="op" value="reactivate" variant="secondary" disabled={pending}>
            Riattiva
          </Button>
        ) : null}
        <Button type="submit" name="op" value="delete" variant="danger-outline" disabled={pending}>
          Elimina
        </Button>
      </div>
    </form>
  );
}

export function SlotDeactivateForm({ slotId, minDate }: { slotId: string; minDate: string }) {
  return (
    <ConfigChangeForm action={deactivateSlotAction} submitLabel="Disattiva" submitVariant="danger-outline" defaultReason="Fascia oraria soppressa">
      <input type="hidden" name="id" value={slotId} />
      <TextField
        id={`${slotId}-from`}
        label="Disattiva a partire dal giorno"
        name="fromDate"
        type="date"
        min={minDate}
        required
        hint="Le prenotazioni e le lezioni da quel giorno in poi verranno annullate."
        className="max-w-56"
      />
    </ConfigChangeForm>
  );
}

export function NewSlotForm() {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(createSlotAction, {});
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <FormFeedback state={state} />
      <div className="grid gap-3 sm:grid-cols-4">
        <TextField id="new-slot-label" label="Nome" name="label" placeholder="Es. 9ª ora" required />
        <TextField id="new-slot-start" label="Inizio" name="startTime" type="time" required />
        <TextField id="new-slot-end" label="Fine" name="endTime" type="time" required />
        <TextField id="new-slot-from" label="Valida dal (facoltativo)" name="validFrom" type="date" />
      </div>
      <DaysField selected={[1, 2, 3, 4, 5]} idPrefix="new-slot" />
      <div>
        <Button type="submit" disabled={pending}>
          Aggiungi fascia
        </Button>
      </div>
    </form>
  );
}

export function NewClosureForm() {
  return (
    <ConfigChangeForm action={createClosureAction} submitLabel="Aggiungi chiusura" defaultReason="Scuola chiusa">
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField id="closure-start" label="Dal" name="startDate" type="date" required />
        <TextField id="closure-end" label="Al (vuoto = un giorno)" name="endDate" type="date" />
        <TextField id="closure-reason" label="Motivo" name="closureReason" placeholder="Es. Vacanze di Pasqua" maxLength={120} required />
      </div>
    </ConfigChangeForm>
  );
}

export function DeleteClosureButton({ id, label }: { id: string; label: string }) {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(deleteClosureAction, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} aria-label={`Elimina la chiusura ${label}`}>
        Elimina
      </Button>
      {state.errors ? <span className="text-[13px] text-danger-ink">{state.errors[0]}</span> : null}
    </form>
  );
}

export function LimitsForm({ types, limits }: { types: { type: string; label: string }[]; limits: Record<string, number | null> }) {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(limitsAction, {});
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <FormFeedback state={state} />
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {types.map((t) => (
          <TextField
            key={t.type}
            id={`limit-${t.type}`}
            label={t.label}
            name={`limit-${t.type}`}
            type="number"
            min={1}
            max={60}
            placeholder="Nessun limite"
            defaultValue={limits[t.type] ?? ""}
          />
        ))}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          Salva limiti
        </Button>
      </div>
    </form>
  );
}

"use client";

import { FormFeedback, useManualSubmit, type ActionState } from "@/components/action-form";
import { ConfigChangeForm } from "@/components/config-change-form";
import { Button, SelectField, TextField } from "@/components/ui";
import { ROOM_TYPE_LABELS } from "@/lib/validation/booking";
import { createRoomAction, updateRoomAction } from "./actions";

export type RoomFormData = {
  id?: string;
  name: string;
  code: string;
  type: string;
  floorId: string;
  disciplineId: string | null;
  capacity: number | null;
  equipment: string[];
  bookable: boolean;
  active: boolean;
  bookingPolicy: string;
  requiresApproval: boolean;
  notes: string | null;
};

export type RoomFormOptions = {
  buildings: { id: string; name: string; floors: { id: string; label: string }[] }[];
  disciplines: { id: string; name: string }[];
};

function Check({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked: boolean; hint?: string }) {
  return (
    <label className="flex items-start gap-2 text-[15px]">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-0.5 size-[18px]" />
      <span>
        {label}
        {hint ? <span className="block text-[13px] text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

function RoomFields({ room, options }: { room: RoomFormData; options: RoomFormOptions }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nome" name="name" defaultValue={room.name} required />
        <TextField label="Codice" name="code" defaultValue={room.code} required hint="Come in planimetria, es. 79L1." />
        <SelectField label="Tipo" name="type" defaultValue={room.type}>
          {Object.entries(ROOM_TYPE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <SelectField label="Piano" name="floorId" defaultValue={room.floorId} hint="Cambiando piano l'aula va riposizionata sulla mappa.">
          {options.buildings.map((b) => (
            <optgroup key={b.id} label={b.name}>
              {b.floors.map((f) => (
                <option key={f.id} value={f.id}>
                  {b.name} — {f.label}
                </option>
              ))}
            </optgroup>
          ))}
        </SelectField>
        <SelectField label="Disciplina" name="disciplineId" defaultValue={room.disciplineId ?? ""}>
          <option value="">Nessuna</option>
          {options.disciplines.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </SelectField>
        <TextField label="Posti" name="capacity" type="number" min={1} defaultValue={room.capacity ?? ""} />
        <TextField
          label="Attrezzatura"
          name="equipment"
          defaultValue={room.equipment.join(", ")}
          hint="Separata da virgole, es. LIM, 30 PC, cappa."
        />
        <SelectField label="Chi può prenotare" name="bookingPolicy" defaultValue={room.bookingPolicy}>
          <option value="ALL">Tutti i docenti</option>
          <option value="STAFF_ONLY">Solo staff e amministratori (es. aula magna)</option>
        </SelectField>
        <TextField label="Note" name="notes" defaultValue={room.notes ?? ""} maxLength={500} />
      </div>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2 text-[13px] font-semibold text-ink-soft">Stato</legend>
        <Check name="active" label="Aula attiva" defaultChecked={room.active} hint="Un'aula disattivata sparisce da disponibilità e mappa." />
        <Check name="bookable" label="Prenotabile" defaultChecked={room.bookable} hint="Le lezioni dell'orario restano anche se non è prenotabile." />
        <Check
          name="requiresApproval"
          label="Richiede approvazione"
          defaultChecked={room.requiresApproval}
          hint="Le prenotazioni dei docenti restano in attesa finché lo staff non le approva."
        />
      </fieldset>
    </div>
  );
}

export function NewRoomForm({ options, floorId }: { options: RoomFormOptions; floorId: string }) {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(createRoomAction, {});
  const room: RoomFormData = {
    name: "",
    code: "",
    type: "CLASSROOM",
    floorId,
    disciplineId: null,
    capacity: null,
    equipment: [],
    bookable: true,
    active: true,
    bookingPolicy: "ALL",
    requiresApproval: false,
    notes: null,
  };
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormFeedback state={state} />
      <RoomFields room={room} options={options} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Creazione…" : "Crea aula"}
        </Button>
      </div>
    </form>
  );
}

export function EditRoomForm({ room, options }: { room: RoomFormData; options: RoomFormOptions }) {
  return (
    <ConfigChangeForm action={updateRoomAction} submitLabel="Salva modifiche" defaultReason="Aula non più disponibile">
      <input type="hidden" name="id" value={room.id} />
      <RoomFields room={room} options={options} />
    </ConfigChangeForm>
  );
}

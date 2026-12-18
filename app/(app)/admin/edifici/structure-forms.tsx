"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useManualSubmit, type ActionState } from "@/components/action-form";
import { Button } from "@/components/ui";
import { structureAction } from "./actions";

const INPUT = "h-10 rounded-md border border-control bg-white px-2.5 text-sm text-ink";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-ink-soft">
      {label}
      {children}
    </label>
  );
}

/** Riga modificabile: campi in linea, Salva ed eventualmente Elimina; esito accanto ai pulsanti. */
function InlineForm({ entity, id, children, canDelete, deleteLabel }: { entity: string; id?: string; children: ReactNode; canDelete?: boolean; deleteLabel?: string }) {
  const { state, pending, onSubmit } = useManualSubmit<ActionState>(structureAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  // Dopo un'aggiunta riuscita il modulo "nuovo" torna vuoto.
  useEffect(() => {
    if (!id && state.done) formRef.current?.reset();
  }, [id, state]);
  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-wrap items-end gap-2.5">
      <input type="hidden" name="entity" value={entity} />
      {id ? <input type="hidden" name="id" value={id} /> : null}
      {children}
      <Button type="submit" size="sm" name="op" value="save" variant={id ? "secondary" : "primary"} disabled={pending}>
        {id ? "Salva" : "Aggiungi"}
      </Button>
      {id && canDelete ? (
        <Button type="submit" size="sm" name="op" value="delete" variant="ghost" disabled={pending} aria-label={deleteLabel}>
          Elimina
        </Button>
      ) : null}
      <span role="status" className={`text-[13px] ${state.errors ? "text-danger-ink" : "text-free-ink"}`}>
        {state.errors?.join(" ") ?? state.done ?? ""}
      </span>
    </form>
  );
}

export function BuildingForm({ building }: { building?: { id: string; name: string; code: string; order: number } }) {
  return (
    <InlineForm entity="building" id={building?.id} canDelete deleteLabel={`Elimina l'edificio ${building?.name ?? ""}`}>
      <Field label="Nome">
        <input name="name" defaultValue={building?.name} required className={`${INPUT} w-56`} />
      </Field>
      <Field label="Codice">
        <input name="code" defaultValue={building?.code} required className={`${INPUT} w-24`} />
      </Field>
      <Field label="Ordine">
        <input name="order" type="number" defaultValue={building?.order ?? 0} className={`${INPUT} w-20`} />
      </Field>
    </InlineForm>
  );
}

export function FloorForm({ buildingId, floor, roomCount = 0 }: { buildingId: string; floor?: { id: string; label: string; level: number }; roomCount?: number }) {
  return (
    <InlineForm entity="floor" id={floor?.id} canDelete={roomCount === 0} deleteLabel={`Elimina ${floor?.label ?? ""}`}>
      <input type="hidden" name="buildingId" value={buildingId} />
      <Field label="Piano">
        <input name="label" defaultValue={floor?.label} placeholder="Es. Secondo piano" required className={`${INPUT} w-48`} />
      </Field>
      <Field label="Livello">
        <input name="level" type="number" defaultValue={floor?.level ?? ""} required className={`${INPUT} w-20`} />
      </Field>
      {floor ? <span className="pb-2.5 text-[13px] text-muted">{roomCount === 1 ? "1 aula" : `${roomCount} aule`}</span> : null}
    </InlineForm>
  );
}

export function DisciplineForm({ discipline, roomCount = 0 }: { discipline?: { id: string; name: string; color: string }; roomCount?: number }) {
  return (
    <InlineForm entity="discipline" id={discipline?.id} canDelete={roomCount === 0} deleteLabel={`Elimina la disciplina ${discipline?.name ?? ""}`}>
      <Field label="Colore">
        <input name="color" type="color" defaultValue={discipline?.color ?? "#1f4e79"} className="h-10 w-14 rounded-md border border-control bg-white p-1" />
      </Field>
      <Field label="Disciplina">
        <input name="name" defaultValue={discipline?.name} required className={`${INPUT} w-64`} />
      </Field>
      {discipline ? <span className="pb-2.5 text-[13px] text-muted">{roomCount === 1 ? "1 aula" : `${roomCount} aule`}</span> : null}
    </InlineForm>
  );
}

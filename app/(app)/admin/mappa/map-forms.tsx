"use client";

import { startTransition, useActionState, type ReactNode } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { floorGridAction, roomPositionAction, type MapFormState } from "./actions";

function useManualSubmit(action: (prev: MapFormState, data: FormData) => Promise<MapFormState>) {
  const [state, formAction, pending] = useActionState<MapFormState, FormData>(action, {});
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => formAction(data));
  };
  return { state, pending, onSubmit };
}

function Feedback({ state }: { state: MapFormState }) {
  if (state.errors?.length) {
    return (
      <Alert kind="error">
        {state.errors.map((e) => (
          <p key={e}>{e}</p>
        ))}
      </Alert>
    );
  }
  return state.done ? <Alert kind="success">{state.done}</Alert> : null;
}

function NumberField(props: { label: string; name: string; defaultValue?: number | null; max: number }) {
  return (
    <TextField
      label={props.label}
      name={props.name}
      type="number"
      inputMode="numeric"
      min={0}
      max={props.max}
      defaultValue={props.defaultValue ?? ""}
    />
  );
}

/** Posizione di un'aula: X e Y dall'angolo in alto a sinistra, in celle della griglia. */
export function RoomPositionForm(props: {
  roomId: string;
  rect: { x: number; y: number; width: number; height: number } | null;
  grid: { width: number; height: number };
  children?: ReactNode;
}) {
  const { state, pending, onSubmit } = useManualSubmit(roomPositionAction);
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="roomId" value={props.roomId} />
      <Feedback state={state} />
      <div className="grid grid-cols-2 gap-3">
        <NumberField label="X (colonna)" name="x" defaultValue={props.rect?.x} max={props.grid.width} />
        <NumberField label="Y (riga)" name="y" defaultValue={props.rect?.y} max={props.grid.height} />
        <NumberField label="Larghezza" name="width" defaultValue={props.rect?.width ?? 2} max={props.grid.width} />
        <NumberField label="Altezza" name="height" defaultValue={props.rect?.height ?? 2} max={props.grid.height} />
      </div>
      {props.children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="op" value="save" disabled={pending}>
          {pending ? "Salvataggio…" : "Salva posizione"}
        </Button>
        {props.rect ? (
          <Button type="submit" name="op" value="remove" variant="secondary" disabled={pending}>
            Togli dalla mappa
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function FloorGridForm(props: { floorId: string; width: number; height: number }) {
  const { state, pending, onSubmit } = useManualSubmit(floorGridAction);
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <input type="hidden" name="floorId" value={props.floorId} />
      <Feedback state={state} />
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Colonne" name="gridWidth" defaultValue={props.width} max={200} />
        <NumberField label="Righe" name="gridHeight" defaultValue={props.height} max={200} />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Salvataggio…" : "Aggiorna griglia"}
        </Button>
      </div>
    </form>
  );
}

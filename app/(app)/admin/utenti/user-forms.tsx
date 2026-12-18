"use client";

import { useState } from "react";
import Link from "next/link";
import { FormFeedback, useManualSubmit } from "@/components/action-form";
import { Alert, Button, Card, SelectField, TextField } from "@/components/ui";
import { createUserAction, importUsersAction, updateUserAction, type ImportState, type UserFormState } from "./actions";

const ROLE_OPTIONS = [
  ["TEACHER", "Docente"],
  ["STAFF", "Staff (presidenza, segreteria)"],
  ["ADMIN", "Amministratore"],
] as const;

/** La password temporanea si vede una sola volta: va comunicata all'utente. */
function TemporaryPassword({ password }: { password: string }) {
  return (
    <Alert kind="info">
      <p>
        Password temporanea: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[15px] font-semibold">{password}</code>
      </p>
      <p className="mt-1 text-[13px]">Comunicala all&apos;utente: non sarà più visibile. Al primo accesso dovrà cambiarla.</p>
    </Alert>
  );
}

function RoleSelect({ defaultValue }: { defaultValue?: string }) {
  return (
    <SelectField label="Ruolo" name="role" defaultValue={defaultValue ?? "TEACHER"}>
      {ROLE_OPTIONS.map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </SelectField>
  );
}

export function NewUserForm() {
  const { state, pending, onSubmit } = useManualSubmit<UserFormState>(createUserAction, {});
  if (state.password && state.userId) {
    return (
      <div className="flex flex-col gap-3">
        <FormFeedback state={state} />
        <TemporaryPassword password={state.password} />
        <div className="flex gap-2">
          <Link href={`/admin/utenti/${state.userId}`} className="text-brand-700 underline">
            Apri la scheda dell&apos;utente
          </Link>
          <span aria-hidden>·</span>
          <Link href="/admin/utenti" className="text-brand-700 underline">
            Torna all&apos;elenco
          </Link>
        </div>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <FormFeedback state={state} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nome e cognome" name="displayName" required autoComplete="off" />
        <TextField label="Username" name="username" required autoComplete="off" hint="Es. m.rossi: minuscole, numeri, punto o trattino." />
        <TextField label="Email (facoltativa)" name="email" type="email" autoComplete="off" hint="Servirà per l'accesso con Google." />
        <RoleSelect />
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Creazione…" : "Crea utente"}
        </Button>
      </div>
    </form>
  );
}

export function EditUserForm(props: {
  user: { id: string; displayName: string; email: string | null; role: string; active: boolean };
  isSelf: boolean;
}) {
  const { state, pending, onSubmit } = useManualSubmit<UserFormState>(updateUserAction, {});
  const { user } = props;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="id" value={user.id} />
      <FormFeedback state={state} />
      {state.password ? <TemporaryPassword password={state.password} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Nome e cognome" name="displayName" defaultValue={user.displayName} required />
        <TextField label="Email (facoltativa)" name="email" type="email" defaultValue={user.email ?? ""} />
        <RoleSelect defaultValue={user.role} />
        <label className="flex items-center gap-2 self-end pb-2.5 text-[15px]">
          <input type="checkbox" name="active" defaultChecked={user.active} className="size-[18px]" disabled={props.isSelf} />
          Utente attivo
          {props.isSelf ? <input type="hidden" name="active" value="on" /> : null}
        </label>
      </div>
      <p className="text-[13px] text-muted">
        Un utente disattivato non può più accedere; le sue prenotazioni restano e si possono annullare da Amministrazione ›
        Prenotazioni.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="op" value="save" disabled={pending}>
          {pending ? "Salvataggio…" : "Salva modifiche"}
        </Button>
        <Button type="submit" name="op" value="reset" variant="secondary" disabled={pending}>
          Reimposta password
        </Button>
      </div>
    </form>
  );
}

function downloadPasswords(rows: { username: string; displayName: string; password: string }[]) {
  const csv = ["username;nome;password temporanea", ...rows.map((r) => `${r.username};${r.displayName};${r.password}`)].join("\n");
  const url = URL.createObjectURL(new Blob([`﻿${csv}\n`], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "password-temporanee.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportUsersForm() {
  const { state, pending, onSubmit } = useManualSubmit<ImportState>(importUsersAction, {});
  const [dismissed, setDismissed] = useState<ImportState | null>(null);
  const preview = state.preview && dismissed !== state ? state.preview : null;

  if (state.created) {
    return (
      <div className="flex flex-col gap-3">
        <FormFeedback state={state} />
        {state.created.length > 0 ? (
          <>
            <Alert kind="info">
              Le password temporanee si vedono solo adesso: scaricale e consegnale ai docenti. Al primo accesso dovranno
              cambiarle. Il file contiene segreti: non inviarlo per email a più persone e cancellalo dopo l&apos;uso.
            </Alert>
            <div>
              <Button onClick={() => downloadPasswords(state.created!)}>Scarica le password (CSV)</Button>
            </div>
          </>
        ) : null}
        <Link href="/admin/utenti" className="text-brand-700 underline">
          Torna all&apos;elenco degli utenti
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      onChange={() => preview && setDismissed(state)}
      noValidate
      className="flex flex-col gap-4"
    >
      <FormFeedback state={state} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="file" className="text-[13px] font-semibold text-ink-soft">
          File CSV
        </label>
        <input id="file" name="file" type="file" accept=".csv,text/csv,text/plain" className="text-sm" />
        <p className="text-[13px] text-muted">
          Colonne <code>username;nome;email;ruolo</code>. Email e ruolo sono facoltativi (ruolo: docente, staff o admin;
          vuoto = docente). Gli username già presenti vengono saltati.
        </p>
      </div>
      {preview ? (
        <Card className="flex flex-col gap-2 border-brand-100 bg-brand-50 p-4">
          <h2 className="font-bold">Anteprima</h2>
          <p className="text-sm">
            {preview.toCreate.length === 1 ? "1 utente nuovo" : `${preview.toCreate.length} utenti nuovi`}
            {preview.skipped.length ? `, ${preview.skipped.length} già presenti (saltati)` : ""}.
          </p>
          {preview.toCreate.length ? (
            <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-sm text-ink-soft">
              {preview.toCreate.map((u) => (
                <li key={u.username}>
                  {u.displayName} ({u.username})
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" name="confirm" value="1" disabled={pending || preview.toCreate.length === 0}>
              {pending ? "Creazione…" : "Crea gli utenti"}
            </Button>
            <Button variant="secondary" onClick={() => setDismissed(state)} disabled={pending}>
              Annulla
            </Button>
          </div>
        </Card>
      ) : (
        <div>
          <Button type="submit" disabled={pending}>
            {pending ? "Verifica…" : "Verifica il file"}
          </Button>
        </div>
      )}
    </form>
  );
}

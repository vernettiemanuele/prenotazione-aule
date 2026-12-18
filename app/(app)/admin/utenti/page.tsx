import type { Metadata } from "next";
import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { listUsers } from "@/lib/server/user-service";
import { AutoSubmitForm } from "@/components/auto-submit-form";
import { ButtonLink, Card, PageHeader, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Utenti" };

const ROLES = ["TEACHER", "STAFF", "ADMIN"] as const;

export default async function UsersPage({ searchParams }: PageProps<"/admin/utenti">) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 60) : "";
  const role = ROLES.find((r) => r === params.ruolo);
  const stato = params.stato === "disattivati" ? false : params.stato === "tutti" ? undefined : true;
  const users = await listUsers({ q, role, active: stato });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Utenti"
        subtitle="Docenti, staff e amministratori. Le password non sono mai visibili: si possono solo reimpostare."
        actions={
          <>
            <ButtonLink href="/admin/utenti/importa" variant="secondary">
              Importa CSV
            </ButtonLink>
            <ButtonLink href="/admin/utenti/nuovo">Nuovo utente</ButtonLink>
          </>
        }
      />
      <Card className="p-4">
        <AutoSubmitForm action="/admin/utenti" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Cerca
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Nome, username o email"
              className="h-11 w-64 rounded-md border border-control bg-white px-3 text-sm font-normal text-ink"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Ruolo
            <select name="ruolo" defaultValue={role ?? ""} className="h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink">
              <option value="">Tutti</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink-soft">
            Stato
            <select
              name="stato"
              defaultValue={typeof params.stato === "string" ? params.stato : ""}
              className="h-11 rounded-md border border-control bg-white px-2.5 text-sm font-normal text-ink"
            >
              <option value="">Attivi</option>
              <option value="disattivati">Disattivati</option>
              <option value="tutti">Tutti</option>
            </select>
          </label>
          <button type="submit" className={buttonClass("secondary")}>
            Cerca
          </button>
        </AutoSubmitForm>
      </Card>

      <p className="text-sm text-ink-soft">{users.length === 1 ? "1 utente" : `${users.length} utenti`}</p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-line bg-white text-sm">
          <caption className="sr-only">Elenco degli utenti</caption>
          <thead>
            <tr className="bg-subtle text-left text-[13px] text-ink-soft">
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Nome</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Username</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Email</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Ruolo</th>
              <th scope="col" className="border-b border-line px-3.5 py-2.5 font-semibold">Stato</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="[&:last-child>*]:border-b-0">
                <th scope="row" className="border-b border-line-soft px-3.5 py-2.5 text-left font-normal">
                  <Link href={`/admin/utenti/${u.id}`} className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                    {u.displayName}
                  </Link>
                </th>
                <td className="border-b border-line-soft px-3.5 py-2.5">{u.username}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5 text-ink-soft">{u.email ?? "—"}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5">{ROLE_LABELS[u.role]}</td>
                <td className="border-b border-line-soft px-3.5 py-2.5 text-ink-soft">
                  {!u.active ? "Disattivato" : u.mustChangePassword ? "Primo accesso da fare" : "Attivo"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

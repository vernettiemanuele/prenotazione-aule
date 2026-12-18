import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { Card, PageHeader } from "@/components/ui";
import { ImportUsersForm } from "../user-forms";

export const metadata: Metadata = { title: "Importa utenti" };

export default async function ImportUsersPage() {
  await requireRole("ADMIN");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Importa utenti da CSV"
        subtitle="Crea in un colpo solo gli account dei docenti, ognuno con una password temporanea."
      />
      <Card className="max-w-3xl p-5">
        <ImportUsersForm />
      </Card>
    </div>
  );
}

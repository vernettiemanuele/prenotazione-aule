import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { Card, PageHeader } from "@/components/ui";
import { NewUserForm } from "../user-forms";

export const metadata: Metadata = { title: "Nuovo utente" };

export default async function NewUserPage() {
  await requireRole("ADMIN");
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Nuovo utente" subtitle="Viene generata una password temporanea, da cambiare al primo accesso." />
      <Card className="max-w-3xl p-5">
        <NewUserForm />
      </Card>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { formatDateTimeIt, todayInRome } from "@/lib/dates";
import { Card, PageHeader } from "@/components/ui";
import { EditUserForm } from "../user-forms";

export const metadata: Metadata = { title: "Utente" };

export default async function UserPage({ params }: PageProps<"/admin/utenti/[id]">) {
  const admin = await requireRole("ADMIN");
  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) notFound();
  const today = todayInRome();
  const [futureBookings, lessons] = await Promise.all([
    prisma.booking.count({ where: { ownerId: id, kind: "BOOKING", status: { in: ["ACTIVE", "PENDING"] }, date: { gte: today } } }),
    prisma.bookingSeries.count({
      where: { kind: "LESSON", status: "ACTIVE", endDate: { gte: today }, OR: [{ ownerId: id }, { coTeachers: { some: { id } } }] },
    }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={user.displayName}
        subtitle={`${user.username} · creato il ${formatDateTimeIt(user.createdAt)}`}
        actions={
          <Link href="/admin/utenti" className="text-sm text-brand-700 underline">
            Torna all&apos;elenco
          </Link>
        }
      />
      <Card className="max-w-3xl p-5">
        <EditUserForm
          user={{ id: user.id, displayName: user.displayName, email: user.email, role: user.role, active: user.active }}
          isSelf={user.id === admin.id}
        />
      </Card>
      <Card className="max-w-3xl p-5 text-sm text-ink-soft">
        <p>
          Prenotazioni future: <strong>{futureBookings}</strong> ore ·{" "}
          <Link href={`/admin/prenotazioni?docente=${user.id}`} className="text-brand-700 underline">
            vedi
          </Link>
        </p>
        <p>Lezioni settimanali nell&apos;orario: {lessons}</p>
      </Card>
    </div>
  );
}

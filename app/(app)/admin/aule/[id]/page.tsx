import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { Alert, Card, PageHeader } from "@/components/ui";
import { roomFormOptions } from "../options";
import { EditRoomForm } from "../room-forms";

export const metadata: Metadata = { title: "Aula" };

export default async function EditRoomPage({ params, searchParams }: PageProps<"/admin/aule/[id]">) {
  await requireRole("ADMIN");
  const { id } = await params;
  const created = (await searchParams).creata === "1";
  const [room, options] = await Promise.all([prisma.room.findUnique({ where: { id }, include: { floor: true } }), roomFormOptions()]);
  if (!room) notFound();
  const equipment = Array.isArray(room.equipment) ? room.equipment.filter((e): e is string => typeof e === "string") : [];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`${room.code} — ${room.name}`}
        actions={
          <div className="flex flex-wrap gap-4 text-sm">
            <Link href={`/aule/${room.id}`} className="text-brand-700 underline">
              Settimana dell&apos;aula
            </Link>
            <Link href={`/admin/mappa?edificio=${room.floor.buildingId}&piano=${room.floorId}&aula=${room.id}`} className="text-brand-700 underline">
              Posizione sulla mappa
            </Link>
            <Link href="/admin/aule" className="text-brand-700 underline">
              Torna all&apos;elenco
            </Link>
          </div>
        }
      />
      {created ? <Alert kind="success">Aula creata. Ora puoi posizionarla sulla mappa del piano.</Alert> : null}
      <Card className="max-w-3xl p-5">
        <EditRoomForm
          room={{
            id: room.id,
            name: room.name,
            code: room.code,
            type: room.type,
            floorId: room.floorId,
            disciplineId: room.disciplineId,
            capacity: room.capacity,
            equipment,
            bookable: room.bookable,
            active: room.active,
            bookingPolicy: room.bookingPolicy,
            requiresApproval: room.requiresApproval,
            notes: room.notes,
          }}
          options={options}
        />
      </Card>
    </div>
  );
}

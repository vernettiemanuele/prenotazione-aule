import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { Card, PageHeader } from "@/components/ui";
import { roomFormOptions } from "../options";
import { NewRoomForm } from "../room-forms";

export const metadata: Metadata = { title: "Nuova aula" };

export default async function NewRoomPage() {
  await requireRole("ADMIN");
  const options = await roomFormOptions();
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Nuova aula" subtitle="Dopo averla creata potrai posizionarla sulla mappa del piano." />
      <Card className="max-w-3xl p-5">
        <NewRoomForm options={options} floorId={options.buildings[0]?.floors[0]?.id ?? ""} />
      </Card>
    </div>
  );
}

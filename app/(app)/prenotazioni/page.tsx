import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Le mie prenotazioni" };

export default async function MyBookingsPage() {
  await requireUser();
  return <ComingSoon title="Le mie prenotazioni" phase={2} />;
}

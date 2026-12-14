import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Approvazioni" };

export default async function ApprovalsPage() {
  await requireRole("STAFF");
  return <ComingSoon title="Richieste in attesa" phase={5} />;
}

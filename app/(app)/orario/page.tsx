import type { Metadata } from "next";
import { requireRole } from "@/lib/auth/session";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Orario lezioni" };

export default async function TimetablePage() {
  await requireRole("STAFF");
  return <ComingSoon title="Orario curricolare" phase={4} />;
}

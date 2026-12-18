import type { Role } from "@/lib/generated/prisma/enums";
import { hasRole } from "@/lib/auth/permissions";

export type NavIcon = "grid" | "calendar" | "inbox" | "table" | "settings";
export type NavItem = { href: string; label: string; shortLabel: string; icon: NavIcon; minimumRole: Role; badge?: number };

// Voci del menu principale. La visibilità è solo cosmetica: ogni pagina controlla il ruolo lato server.
const NAV_ITEMS: NavItem[] = [
  { href: "/disponibilita", label: "Disponibilità", shortLabel: "Disponibilità", icon: "grid", minimumRole: "TEACHER" },
  { href: "/prenotazioni", label: "Le mie prenotazioni", shortLabel: "Prenotazioni", icon: "calendar", minimumRole: "TEACHER" },
  { href: "/approvazioni", label: "Approvazioni", shortLabel: "Approvazioni", icon: "inbox", minimumRole: "STAFF" },
  { href: "/orario", label: "Orario lezioni", shortLabel: "Orario", icon: "table", minimumRole: "STAFF" },
  { href: "/admin", label: "Amministrazione", shortLabel: "Admin", icon: "settings", minimumRole: "ADMIN" },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => hasRole(role, item.minimumRole));
}

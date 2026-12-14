import type { Role } from "@/lib/generated/prisma/enums";
import { hasRole } from "@/lib/auth/permissions";

export type NavItem = { href: string; label: string; minimumRole: Role };

// Voci del menu principale. La visibilità è solo cosmetica: ogni pagina controlla il ruolo lato server.
const NAV_ITEMS: NavItem[] = [
  { href: "/disponibilita", label: "Disponibilità", minimumRole: "TEACHER" },
  { href: "/prenotazioni", label: "Le mie prenotazioni", minimumRole: "TEACHER" },
  { href: "/approvazioni", label: "Approvazioni", minimumRole: "STAFF" },
  { href: "/orario", label: "Orario lezioni", minimumRole: "STAFF" },
  { href: "/admin", label: "Amministrazione", minimumRole: "ADMIN" },
];

export function navItemsFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => hasRole(role, item.minimumRole));
}

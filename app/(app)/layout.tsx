import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { navItemsFor } from "@/lib/navigation";
import { isStaffOrAdmin } from "@/lib/auth/permissions";
import { countPendingRequests } from "@/lib/server/approval-service";
import { Brand } from "@/components/brand";
import { LogoutButton } from "@/components/logout-button";
import { BottomNav, NavTabs } from "@/components/nav-links";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Contatore delle richieste in attesa accanto ad "Approvazioni" (SPEC §6.5).
  const pending = isStaffOrAdmin(user.role) ? await countPendingRequests() : 0;
  const items = navItemsFor(user.role).map(({ href, label, shortLabel, icon }) => ({
    href,
    label,
    shortLabel,
    icon,
    badge: href === "/approvazioni" && pending > 0 ? pending : undefined,
  }));

  return (
    <>
      <a
        href="#contenuto"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Vai al contenuto
      </a>
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Brand />
          <div className="flex items-center gap-4 text-sm">
            <span className="hidden sm:inline">
              <span className="font-semibold">{user.displayName}</span>{" "}
              <span className="text-muted">· {ROLE_LABELS[user.role]}</span>
            </span>
            <Link href="/cambio-password" className="text-brand-700 underline-offset-2 hover:underline">
              Password
            </Link>
            <LogoutButton className="text-brand-700 underline-offset-2 hover:underline" />
          </div>
        </div>
        <nav aria-label="Menu principale" className="mx-auto hidden max-w-6xl px-4 sm:block sm:px-6">
          <NavTabs items={items} />
        </nav>
      </header>
      <main id="contenuto" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 sm:pb-10 sm:pt-7">
        {children}
      </main>
      <nav aria-label="Menu principale" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white sm:hidden">
        <BottomNav items={items} />
      </nav>
    </>
  );
}

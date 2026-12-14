import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { navItemsFor } from "@/lib/navigation";
import { LogoutButton } from "@/components/logout-button";
import { NavLinks } from "@/components/nav-links";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const items = navItemsFor(user.role).map(({ href, label }) => ({ href, label }));

  return (
    <>
      <a
        href="#contenuto"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Vai al contenuto
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2">
          <Link href="/disponibilita" className="text-lg font-semibold text-slate-900">
            Prenotazione aule
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span>
              <span className="font-medium">{user.displayName}</span>{" "}
              <span className="text-slate-600">({ROLE_LABELS[user.role]})</span>
            </span>
            <Link href="/cambio-password" className="text-blue-700 underline">
              Password
            </Link>
            <LogoutButton className="text-blue-700 underline" />
          </div>
        </div>
        <nav aria-label="Menu principale" className="mx-auto max-w-6xl px-4 pb-2">
          <NavLinks items={items} />
        </nav>
      </header>
      <main id="contenuto" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {children}
      </main>
    </>
  );
}

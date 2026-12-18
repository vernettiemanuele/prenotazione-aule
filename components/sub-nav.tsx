"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Navigazione secondaria di una sezione (es. Orario: editor, import, classi). */
export function SubNav({ label, items }: { label: string; items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  // La voce corrente è la più specifica che corrisponde al percorso (es. /admin/utenti/123 → Utenti).
  const current = items
    .map((i) => i.href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => {
        const isCurrent = item.href === current;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isCurrent ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-sm ${
              isCurrent ? "border-brand-700 bg-brand-700 font-semibold text-white" : "border-control bg-white text-ink hover:bg-subtle"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

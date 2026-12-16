"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Navigazione secondaria di una sezione (es. Orario: editor, import, classi). */
export function SubNav({ label, items }: { label: string; items: { href: string; label: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => {
        const current = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 text-sm ${
              current ? "border-brand-700 bg-brand-700 font-semibold text-white" : "border-control bg-white text-ink hover:bg-subtle"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { NavIcon } from "@/lib/navigation";
import { CalendarIcon, GridIcon, InboxIcon, SettingsIcon, TableIcon } from "./icons";

type Item = { href: string; label: string; shortLabel: string; icon: NavIcon };

const ICONS = { grid: GridIcon, calendar: CalendarIcon, inbox: InboxIcon, table: TableIcon, settings: SettingsIcon };

function useIsCurrent() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Schede sotto l'intestazione (da tablet in su). */
export function NavTabs({ items }: { items: Item[] }) {
  const isCurrent = useIsCurrent();
  return (
    <ul className="flex gap-1">
      {items.map((item) => {
        const current = isCurrent(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={`block border-b-[3px] px-3.5 py-2.5 text-[15px] ${
                current
                  ? "border-brand-700 font-semibold text-brand-700"
                  : "border-transparent font-medium text-ink-soft hover:border-line hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Barra in basso su smartphone. */
export function BottomNav({ items }: { items: Item[] }) {
  const isCurrent = useIsCurrent();
  return (
    <ul className="grid h-16" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((item) => {
        const current = isCurrent(item.href);
        const Icon = ICONS[item.icon];
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={current ? "page" : undefined}
              className={`flex h-full flex-col items-center justify-center gap-0.5 border-t-[3px] text-xs ${
                current ? "border-brand-700 font-bold text-brand-700" : "border-transparent font-medium text-ink-soft"
              }`}
            >
              <Icon size={22} />
              {item.shortLabel}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

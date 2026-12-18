// Schede a pillola fatte di link (edificio, piano, livello della mappa): lo stato sta nell'URL.
import Link from "next/link";

export function TabLinks({ label, items }: { label: string; items: { key: string; text: string; href: string; current: boolean }[] }) {
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.current ? "page" : undefined}
              className={`inline-flex h-10 items-center rounded-full border px-4 text-sm ${
                item.current
                  ? "border-brand-700 bg-brand-700 font-semibold text-white"
                  : "border-control bg-white text-ink hover:bg-subtle"
              }`}
            >
              {item.text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

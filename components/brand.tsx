import Link from "next/link";

/** Marchio testuale dell'app. La barretta blu è il segnaposto del logo della scuola. */
export function Brand({ href = "/disponibilita" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 text-ink no-underline">
      <span aria-hidden="true" className="h-9 w-1.5 rounded-sm bg-brand-700" />
      <span>
        <span className="block text-xs font-semibold uppercase tracking-[0.06em] text-muted">
          I.I.S. «M. Delpozzo» · Cuneo
        </span>
        <span className="block text-lg font-bold leading-tight">Prenotazione aule</span>
      </span>
    </Link>
  );
}

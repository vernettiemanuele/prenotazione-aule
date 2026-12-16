import { ButtonLink } from "./ui";

/**
 * Contenuto delle pagine d'errore (403, 404). Next le mostra dentro il layout più vicino:
 * nell'area protetta compaiono già sotto intestazione e menu, quindi qui non se ne aggiunge un altro.
 */
export function ErrorPage({ code, title, message }: { code: string; title: string; message: string }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-start gap-3 px-4 py-16 sm:px-6">
      <p className="text-sm font-semibold uppercase tracking-wide text-muted">Errore {code}</p>
      <h1 className="text-[28px] font-bold">{title}</h1>
      <p className="text-ink-soft">{message}</p>
      <ButtonLink href="/disponibilita" className="mt-3">
        Torna alla disponibilità
      </ButtonLink>
    </div>
  );
}

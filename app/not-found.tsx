import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl flex-1 px-4 py-12">
      <h1 className="text-2xl font-semibold">Pagina non trovata</h1>
      <p className="mt-2 text-slate-700">L&apos;indirizzo richiesto non esiste.</p>
      <Link href="/disponibilita" className="mt-4 inline-block text-blue-700 underline">
        Torna alla disponibilità
      </Link>
    </main>
  );
}

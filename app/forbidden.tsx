import Link from "next/link";

export default function Forbidden() {
  return (
    <main className="mx-auto max-w-xl flex-1 px-4 py-12">
      <h1 className="text-2xl font-semibold">Accesso non consentito</h1>
      <p className="mt-2 text-slate-700">Non hai i permessi per aprire questa pagina (errore 403).</p>
      <Link href="/disponibilita" className="mt-4 inline-block text-blue-700 underline">
        Torna alla disponibilità
      </Link>
    </main>
  );
}

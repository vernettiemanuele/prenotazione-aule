import { todayInRome } from "@/lib/dates";

function schoolYearLabel(today: string) {
  const [year, month] = today.split("-").map(Number);
  const start = month >= 9 ? year : year - 1;
  return `A.s. ${start}/${start + 1}`;
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-ground md:flex-row">
      <section className="flex flex-col justify-between gap-8 bg-brand-700 px-6 py-8 text-white md:w-[44%] md:px-14 md:py-14">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-brand-100">
            Istituto di Istruzione Superiore
          </p>
          <p className="mt-1.5 text-2xl font-bold md:text-[30px]">«Mario Delpozzo»</p>
          <p className="mt-1 text-brand-100">Cuneo</p>
        </div>
        <div className="hidden max-w-md md:block">
          <div aria-hidden="true" className="mb-5 h-1 w-12 rounded-sm bg-brand-100" />
          <p className="text-[26px] font-semibold leading-snug">Aule e laboratori, liberi e occupati, ora per ora.</p>
          <p className="mt-3.5 leading-relaxed text-[#dbe3f0]">
            Consulta la disponibilità, prenota per una o più ore anche ogni settimana e gestisci le tue prenotazioni.
          </p>
        </div>
        <p className="hidden text-sm text-brand-100 md:block">{schoolYearLabel(todayInRome())}</p>
      </section>
      <main className="flex flex-1 items-start justify-center px-6 py-10 md:items-center md:py-12">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}

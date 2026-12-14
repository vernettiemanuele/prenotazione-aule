export function ComingSoon({ title, phase, children }: { title: string; phase: number; children?: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-slate-700">Questa sezione sarà disponibile con la fase {phase} dello sviluppo.</p>
      {children}
    </section>
  );
}

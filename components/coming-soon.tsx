import { Card, PageHeader } from "./ui";

export function ComingSoon({ title, phase, children }: { title: string; phase: number; children?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <PageHeader title={title} />
      <Card className="p-5">
        <p className="text-ink-soft">Questa sezione sarà disponibile con la fase {phase} dello sviluppo.</p>
      </Card>
      {children}
    </section>
  );
}

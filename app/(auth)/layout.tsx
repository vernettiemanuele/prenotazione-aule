export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <p className="mb-1 text-sm font-medium text-slate-600">I.I.S. &quot;M. Delpozzo&quot; — Cuneo</p>
        {children}
      </div>
    </main>
  );
}

import { requireRole } from "@/lib/auth/session";

// Primo filtro per l'intera sezione; ogni pagina e ogni Server Action di /admin ripete il controllo.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("ADMIN");
  return <>{children}</>;
}

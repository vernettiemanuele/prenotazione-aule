import { requireRole } from "@/lib/auth/session";
import { SubNav } from "@/components/sub-nav";

// Primo filtro per l'intera sezione; ogni pagina e ogni Server Action di /admin ripete il controllo.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("ADMIN");
  return (
    <div className="flex flex-col gap-5">
      <SubNav
        label="Sezioni dell'amministrazione"
        items={[
          { href: "/admin", label: "Panoramica" },
          { href: "/admin/utenti", label: "Utenti" },
          { href: "/admin/aule", label: "Aule" },
          { href: "/admin/edifici", label: "Edifici e discipline" },
          { href: "/admin/mappa", label: "Mappa" },
          { href: "/admin/calendario", label: "Calendario" },
          { href: "/admin/prenotazioni", label: "Prenotazioni" },
          { href: "/admin/registro", label: "Registro attività" },
        ]}
      />
      {children}
    </div>
  );
}

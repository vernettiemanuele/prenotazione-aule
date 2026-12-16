import { requireRole } from "@/lib/auth/session";
import { SubNav } from "@/components/sub-nav";

// Primo filtro per l'intera sezione; ogni pagina e ogni Server Action di /orario ripete il controllo.
export default async function TimetableLayout({ children }: { children: React.ReactNode }) {
  await requireRole("STAFF");
  return (
    <div className="flex flex-col gap-5">
      <SubNav
        label="Sezioni dell'orario"
        items={[
          { href: "/orario", label: "Orario per aula" },
          { href: "/orario/importa", label: "Importa CSV" },
          { href: "/orario/classi", label: "Classi" },
        ]}
      />
      {children}
    </div>
  );
}

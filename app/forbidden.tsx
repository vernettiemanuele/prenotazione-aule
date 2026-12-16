import { ErrorPage } from "@/components/error-page";

export default function Forbidden() {
  return (
    <ErrorPage code="403" title="Accesso non consentito" message="Non hai i permessi per aprire questa pagina." />
  );
}

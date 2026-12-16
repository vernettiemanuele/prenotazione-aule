import { describe, expect, it } from "vitest";
import { parseUsersCsv } from "@/lib/users/import-csv";

describe("CSV degli utenti", () => {
  it("legge username, nome, email facoltativa e ruolo (vuoto = docente)", () => {
    const csv = ["username;nome;email;ruolo", "N.Actis;Nadia Actis;;docente", "segreteria;Segreteria  Didattica;segreteria@scuola.it;staff", "c.bruno;Chiara Bruno"].join("\n");
    const { users, errors } = parseUsersCsv(csv);
    expect(errors).toEqual([]);
    expect(users).toEqual([
      { line: 2, username: "n.actis", displayName: "Nadia Actis", email: null, role: "TEACHER" },
      { line: 3, username: "segreteria", displayName: "Segreteria Didattica", email: "segreteria@scuola.it", role: "STAFF" },
      { line: 4, username: "c.bruno", displayName: "Chiara Bruno", email: null, role: "TEACHER" },
    ]);
  });

  it("segnala username non validi, ruoli sconosciuti, email errate e doppioni", () => {
    const csv = ["nome cognome;Mario Rossi", "m.rossi;Mario Rossi;posta;preside", "a.b;A B;x@y.it", "a.b;Altro;x@y.it"].join("\n");
    expect(parseUsersCsv(csv).errors).toEqual([
      { line: 1, message: 'username "nome cognome" non valido (lettere minuscole, numeri, punto, trattino)' },
      { line: 2, message: 'email "posta" non valida; ruolo "preside" non valido (docente, staff, admin)' },
      { line: 4, message: "username già presente alla riga 3; email già presente alla riga 3" },
    ]);
  });
});

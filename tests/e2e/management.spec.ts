// Fase 7: amministrazione. Utenti (creazione e primo accesso), chiusura con anteprima e
// annullamento in blocco, sezioni raggiungibili solo dall'admin.
// Il nome del file lo fa girare dopo auth e booking (stesso database): cambia la password
// dell'admin e aggiunge prenotazioni di g.verdi.
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN_PASSWORD, E2E_DEMO_PASSWORD } from "../../playwright.config";
import { addDays, closureOn, isoWeekday } from "../../lib/booking/calendar";
import { formatDateIt, todayInRome } from "../../lib/dates";
import { CLOSURES } from "../../prisma/seed-data";

function schoolDay(offset: number): string {
  let day = addDays(todayInRome(), offset);
  while (isoWeekday(day) > 5 || closureOn(CLOSURES, day)) day = addDays(day, 1);
  return day;
}

async function login(page: Page, username: string, password = E2E_DEMO_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Accedi" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 5000 }).catch(() => undefined);
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Esci" }).click();
  await expect(page).toHaveURL(/\/login/);
}

/** L'admin del seed deve cambiare password al primo accesso; un altro test potrebbe averlo già fatto. */
async function loginAdmin(page: Page) {
  const changed = "nuova-password-admin-sicura";
  await login(page, "admin", changed);
  if (/\/login/.test(page.url())) {
    await login(page, "admin", E2E_ADMIN_PASSWORD);
    await expect(page).toHaveURL(/\/cambio-password$/);
    await page.getByLabel("Password attuale").fill(E2E_ADMIN_PASSWORD);
    await page.getByLabel("Nuova password", { exact: true }).fill(changed);
    await page.getByLabel("Ripeti la nuova password").fill(changed);
    await page.getByRole("button", { name: "Cambia password" }).click();
  }
  await expect(page).toHaveURL(/\/disponibilita/);
}

const adminNav = (page: Page) => page.getByRole("navigation", { name: "Sezioni dell'amministrazione" });

test("l'admin crea un utente, che al primo accesso deve cambiare la password", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin");
  await adminNav(page).getByRole("link", { name: "Utenti" }).click();
  await page.getByRole("link", { name: "Nuovo utente" }).click();
  await page.getByLabel("Nome e cognome").fill("Paolo Neri");
  await page.getByLabel("Username").fill("p.neri");
  await page.getByLabel("Ruolo").selectOption("TEACHER");
  await page.getByRole("button", { name: "Crea utente" }).click();
  await expect(page.getByText("Utente creato.")).toBeVisible();
  const password = (await page.locator("code").first().textContent())!.trim();
  expect(password.length).toBeGreaterThanOrEqual(12);

  // Username già usato: errore nel modulo.
  await page.goto("/admin/utenti/nuovo");
  await page.getByLabel("Nome e cognome").fill("Altro Neri");
  await page.getByLabel("Username").fill("p.neri");
  await page.getByRole("button", { name: "Crea utente" }).click();
  await expect(page.getByText("Username o email già usati da un altro utente.")).toBeVisible();

  await page.goto("/admin/utenti?q=neri");
  await expect(page.getByRole("row", { name: /Paolo Neri/ })).toContainText("Primo accesso da fare");
  await logout(page);

  await login(page, "p.neri", password);
  await expect(page).toHaveURL(/\/cambio-password$/);
});

test("chiusura su un giorno con prenotazioni: anteprima, annullamento con motivo, poi eliminazione", async ({ page }) => {
  const day = schoolDay(40); // lontano dalle prenotazioni dimostrative del seed (primi giorni di scuola)
  await login(page, "g.verdi");
  await page.goto(`/disponibilita?data=${day}&ora=8`);
  await page.getByRole("link", { name: "Prenota Laboratorio Elettronica" }).click();
  await page.getByLabel("Classe").selectOption({ label: "3A INF" });
  await page.getByLabel("Motivo").fill("Prova pratica");
  await page.getByRole("button", { name: "Prenota 8ª ora" }).click();
  await expect(page).toHaveURL(/\/prenotazioni\?esito=creata$/);
  await logout(page);

  await loginAdmin(page);
  await page.goto("/admin/calendario");
  await page.getByLabel("Dal", { exact: true }).fill(day);
  await page.getByLabel("Motivo", { exact: true }).fill("Elezioni");
  await page.getByRole("button", { name: "Aggiungi chiusura" }).click();

  // Niente è salvato finché non si conferma.
  await expect(page.getByRole("heading", { name: "1 prenotazione coinvolta: verranno annullate" })).toBeVisible();
  await expect(page.getByText(`${formatDateIt(day)}, 8ª ora`)).toContainText("Giulia Verdi — Prova pratica");
  await page.getByLabel("Motivo dell'annullamento").fill("Chiusura: elezioni");
  await page.getByRole("button", { name: "Conferma e annulla le prenotazioni" }).click();
  await expect(page.getByText("Chiusura aggiunta. Annullata 1 prenotazione.")).toBeVisible();
  const closure = page.getByRole("listitem").filter({ hasText: "Elezioni" });
  await expect(closure).toContainText(formatDateIt(day));

  // Il giorno non è più prenotabile.
  await page.goto(`/disponibilita?data=${day}&ora=8`);
  await expect(page.getByText(/Scuola chiusa|chiusa/).first()).toBeVisible();

  // Pulizia: la chiusura si elimina (gli altri test usano lo stesso database).
  await page.goto("/admin/calendario");
  await page.getByRole("button", { name: `Elimina la chiusura Elezioni, ${formatDateIt(day)}` }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Elezioni" })).toHaveCount(0);
  await logout(page);

  await login(page, "g.verdi");
  await page.goto("/prenotazioni?vista=storico");
  const item = page.getByRole("listitem").filter({ hasText: "Prova pratica" });
  await expect(item).toContainText("Annullata");
  await expect(item).toContainText("Chiusura: elezioni");
});

test("le sezioni dell'amministrazione si aprono; il registro mostra le operazioni", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin");
  for (const [link, heading] of [
    ["Aule", "Aule"],
    ["Edifici e discipline", "Edifici e discipline"],
    ["Calendario", "Calendario"],
    ["Prenotazioni", "Tutte le prenotazioni"],
    ["Registro attività", "Registro attività"],
  ] as const) {
    await adminNav(page).getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
  await expect(page.getByRole("listitem").filter({ hasText: "Accesso non riuscito" }).first()).toBeVisible();

  await page.goto("/admin/aule?q=79L1");
  await page.getByRole("link", { name: "79L1" }).click();
  await expect(page.getByRole("heading", { name: "79L1 — Laboratorio Chimica biennio" })).toBeVisible();
  await expect(page.getByLabel("Richiede approvazione")).toBeChecked();
});

test("il docente non apre le pagine di amministrazione", async ({ page }) => {
  await login(page, "m.rossi");
  for (const path of ["/admin/utenti", "/admin/aule", "/admin/calendario", "/admin/prenotazioni", "/admin/registro"]) {
    expect((await page.goto(path))?.status(), path).toBe(403);
  }
});

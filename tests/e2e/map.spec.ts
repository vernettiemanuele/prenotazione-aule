// Fase 6: mappa nella disponibilità, vista settimanale dell'aula, editor di posizionamento.
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN_PASSWORD, E2E_DEMO_PASSWORD } from "../../playwright.config";
import { addDays, closureOn, isoWeekday } from "../../lib/booking/calendar";
import { todayInRome } from "../../lib/dates";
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

test("dalla mappa: edificio, piano, dettaglio dell'aula e prenotazione", async ({ page }) => {
  const day = schoolDay(8);
  await login(page, "g.verdi");
  await expect(page).toHaveURL(/\/disponibilita$/);
  await page.goto(`/disponibilita?data=${day}&ora=7`);
  await page.getByRole("link", { name: "Mappa" }).click();
  await expect(page).toHaveURL(/vista=mappa/);

  await page.getByRole("navigation", { name: "Edificio" }).getByRole("link", { name: "Aule esterne" }).click();
  const map = page.getByRole("group", { name: "Mappa: Aule esterne, piano unico" });
  await expect(map).toBeVisible();
  await map.getByRole("link", { name: /^86EI, Aula 86EI: libera/ }).click();

  const panel = page.getByRole("heading", { name: "Aula 86EI" }).locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]");
  await expect(panel).toContainText("Aule esterne, piano unico");
  await panel.getByRole("link", { name: "Prenota Aula 86EI" }).click();
  await expect(page.getByRole("heading", { name: "Prenota Aula 86EI" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "7ª ora, 13:55" })).toBeChecked();
});

test("livello discipline e filtri: le aule restano sulla mappa", async ({ page }) => {
  await login(page, "g.verdi");
  await page.goto(`/disponibilita?data=${schoolDay(8)}&ora=2&vista=mappa&tipo=LAB`);
  // Il seminterrato dell'edificio principale ha laboratori e aule: le aule non spariscono.
  await expect(page.getByRole("link", { name: /^13SI,/ })).toBeVisible();
  await expect(page.getByText("Riquadri attenuati: non corrispondono ai filtri")).toBeVisible();
  await page.getByRole("navigation", { name: "Colori della mappa" }).getByRole("link", { name: "Discipline" }).click();
  await expect(page.getByRole("list", { name: "Legenda delle discipline" })).toBeVisible();
});

test("vista settimanale dell'aula: lezioni e navigazione tra le settimane", async ({ page }) => {
  // Un lunedì di scuola: nel seed il Laboratorio Multimediale 1 ha lezione il lunedì in 1ª e 2ª ora.
  let monday = schoolDay(8);
  while (isoWeekday(monday) !== 1 || closureOn(CLOSURES, monday)) monday = addDays(monday, 1);
  await login(page, "g.verdi");
  await page.goto(`/disponibilita?data=${monday}&ora=1`);
  await page.getByRole("link", { name: /^Laboratorio Multimediale 1\s*, settimana dell'aula$/ }).click();
  await expect(page.getByRole("heading", { name: "Laboratorio Multimediale 1" })).toBeVisible();
  const table = page.getByRole("table");
  await expect(table).toContainText("Lezione");
  const title = page.getByText(/^Settimana dal /);
  const before = await title.innerText();
  await page.getByRole("link", { name: "Settimana successiva" }).click();
  await expect(title).not.toHaveText(before);
  await page.getByRole("link", { name: "Settimana precedente" }).click();
  await expect(title).toHaveText(before);
});

test("l'admin sposta un'aula sulla mappa; sovrapposizioni rifiutate", async ({ page }) => {
  await loginAdmin(page);
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Sezioni dell'amministrazione" }).getByRole("link", { name: "Mappa" }).click();
  await page.getByRole("navigation", { name: "Edificio" }).getByRole("link", { name: "Aule esterne" }).click();
  await page.getByRole("link", { name: /^86EI, Aula 86EI/ }).click();
  await expect(page.getByLabel("X (colonna)")).toHaveValue("5");
  // Il modulo della griglia mostra le misure del piano corrente.
  await expect(page.getByLabel("Colonne")).toHaveValue("14");

  // Toccare 85EI (colonne 2–3) è ammesso, sovrapporla no.
  await page.getByLabel("X (colonna)").fill("3");
  await page.getByRole("button", { name: "Salva posizione" }).click();
  await expect(page.getByText("Si sovrappone a: 85EI.")).toBeVisible();
  await expect(page.getByLabel("X (colonna)")).toHaveValue("3");

  await page.getByRole("button", { name: "Togli dalla mappa" }).click();
  await expect(page.getByText("Aula tolta dalla mappa.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^86EI, Aula 86EI/ })).toHaveCount(0);

  await page.getByLabel("X (colonna)").fill("5");
  await page.getByRole("button", { name: "Salva posizione" }).click();
  await expect(page.getByText("Posizione salvata.")).toBeVisible();
  await expect(page.getByRole("link", { name: /^86EI, Aula 86EI: colonna 5, riga 0/ })).toBeVisible();
});

test("lo staff non accede all'editor della mappa", async ({ page }) => {
  await login(page, "staff");
  await expect(page).toHaveURL(/\/disponibilita$/);
  expect((await page.goto("/admin/mappa"))?.status()).toBe(403);
});

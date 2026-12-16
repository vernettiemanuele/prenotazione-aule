// Fase 4: lo staff assegna una lezione dall'editor a griglia; per i docenti l'aula risulta
// "Lezione" e non prenotabile. I docenti non accedono alla gestione dell'orario.
import { expect, test, type Page } from "@playwright/test";
import { E2E_DEMO_PASSWORD } from "../../playwright.config";
import { addDays, closureOn, isoWeekday } from "../../lib/booking/calendar";
import { todayInRome } from "../../lib/dates";
import { CLOSURES } from "../../prisma/seed-data";

async function login(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(E2E_DEMO_PASSWORD);
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page).toHaveURL(/\/disponibilita$/);
}

/** Primo martedì da domani in poi, fuori dalle chiusure. */
function nextTuesday(): string {
  let day = addDays(todayInRome(), 1);
  while (isoWeekday(day) !== 2 || closureOn(CLOSURES, day)) day = addDays(day, 1);
  return day;
}

test("lo staff assegna una lezione e l'aula non è più prenotabile in quell'ora", async ({ page }) => {
  await login(page, "staff");
  // Una prenotazione già presente nella cella che diventerà lezione.
  await page.goto(`/disponibilita?data=${nextTuesday()}&ora=3`);
  await page.getByRole("link", { name: "Prenota Aula 05SI" }).click();
  await page.getByLabel("Classe").selectOption({ label: "3A INF" });
  await page.getByLabel("Motivo").fill("Riunione");
  await page.getByRole("button", { name: "Prenota 3ª ora" }).click();
  await expect(page).toHaveURL(/esito=creata/);

  await page.getByRole("navigation", { name: "Menu principale" }).getByRole("link", { name: "Orario lezioni" }).click();
  await expect(page.getByRole("heading", { name: "Orario per aula" })).toBeVisible();

  await page.getByLabel("Aula").selectOption({ label: "05SI — Aula 05SI" });
  await expect(page).toHaveURL(/aula=/);
  await page.locator("label").filter({ has: page.getByRole("checkbox", { name: /^Mar, 3ª ora/ }) }).click();
  await page.getByLabel("Classe").fill("2b inf");
  await page.getByLabel("Docente").selectOption({ label: "Mario Rossi" });
  await page.getByRole("button", { name: "Assegna lezione" }).click();

  const preview = page.getByRole("region", { name: /Anteprima/ });
  await expect(preview).toContainText("1 lezione settimanale da creare");
  await expect(preview).toContainText("Classi nuove: 2B INF");
  await expect(preview).toContainText("1 prenotazione in conflitto");
  await expect(preview).toContainText("Segreteria Didattica — Riunione");
  await preview.getByLabel("Motivo dell'annullamento").fill("Nuovo orario");
  await preview.getByRole("button", { name: "Conferma: assegna la lezione" }).click();
  await expect(
    page.getByText("Orario aggiornato: 1 lezione creata, 0 sostituite, 1 prenotazioni annullate, classi aggiunte: 2B INF."),
  ).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^Mar, 3ª ora/ }).locator("..")).toContainText("2B INF");

  // Vista del docente.
  await page.getByRole("button", { name: "Esci" }).click();
  await expect(page).toHaveURL(/\/login/);
  await login(page, "g.verdi");
  await page.goto(`/disponibilita?data=${nextTuesday()}&ora=3`);
  const row = page.getByRole("row", { name: /Aula 05SI/ });
  await expect(row).toContainText("Lezione");
  await expect(row).toContainText("2B INF · Mario Rossi");
  await expect(page.getByRole("link", { name: "Prenota Aula 05SI" })).toHaveCount(0);

  for (const path of ["/orario", "/orario/importa", "/orario/classi"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(403);
  }
});

test("import CSV: le righe in errore bloccano l'importazione e vengono indicate", async ({ page }) => {
  await login(page, "staff");
  await page.goto("/orario/importa");
  await page.getByLabel("Oppure incolla il contenuto").fill(["aula;giorno;fascia;classe;docente", "05SI;mer;1;2B INF;m.rossi", "99ZZ;mer;2;2B INF;m.rossi"].join("\n"));
  await page.getByRole("button", { name: "Verifica il file" }).click();
  await expect(page.getByRole("region", { name: "1 riga in errore" })).toContainText('Riga 3: aula "99ZZ" non trovata');
  await expect(page.getByText("Correggi le righe in errore e riprova")).toBeVisible();
});

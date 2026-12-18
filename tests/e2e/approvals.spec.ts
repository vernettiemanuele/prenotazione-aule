// Fase 5: richiesta su un'aula con approvazione → approvazione dello staff → attiva per il docente.
import { expect, test, type Page } from "@playwright/test";
import { E2E_DEMO_PASSWORD } from "../../playwright.config";
import { addDays, closureOn, isoWeekday } from "../../lib/booking/calendar";
import { todayInRome } from "../../lib/dates";
import { CLOSURES } from "../../prisma/seed-data";

function requestDay(offset: number): string {
  let day = addDays(todayInRome(), offset);
  while (isoWeekday(day) > 5 || closureOn(CLOSURES, day)) day = addDays(day, 1);
  return day;
}

async function login(page: Page, username: string) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(E2E_DEMO_PASSWORD);
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page).toHaveURL(/\/disponibilita$/);
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Esci" }).click();
  await expect(page).toHaveURL(/\/login/);
}

async function request(page: Page, day: string, slot: number, purpose: string) {
  await page.goto(`/disponibilita?data=${day}&ora=${slot}`);
  await page.getByRole("link", { name: "Richiedi Laboratorio Chimica biennio" }).click();
  await page.getByLabel("Classe").selectOption({ label: "3A INF" });
  await page.getByLabel("Motivo").fill(purpose);
  await page.getByRole("button", { name: `Richiedi ${slot}ª ora` }).click();
  await expect(page.getByText("Richiesta inviata: la prenotazione resta in attesa di approvazione.")).toBeVisible();
}

test("richiesta su aula con approvazione: lo staff approva, il docente la trova confermata", async ({ page }) => {
  const day = requestDay(9);
  await login(page, "m.rossi");
  await request(page, day, 5, "Titolazione acido-base");
  const item = page.getByRole("listitem").filter({ hasText: "Titolazione acido-base" });
  await expect(item).toContainText("In attesa");
  await logout(page);

  await login(page, "staff");
  const nav = page.getByRole("navigation", { name: "Menu principale" }).first();
  await expect(nav.getByRole("link", { name: /^Approvazioni.*\d+ richiest[ae] in attesa$/ })).toBeVisible();
  await nav.getByRole("link", { name: /Approvazioni/ }).click();
  const card = page.getByRole("listitem").filter({ hasText: "Titolazione acido-base" });
  await expect(card).toContainText("Mario Rossi");
  await expect(card).toContainText("Aula con approvazione");
  await card.getByRole("button", { name: /^Approva/ }).click();
  await expect(page.getByText("Richiesta approvata.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Titolazione acido-base" })).toHaveCount(0);
  await logout(page);

  await login(page, "m.rossi");
  await page.goto("/prenotazioni");
  await expect(page.getByRole("listitem").filter({ hasText: "Titolazione acido-base" })).toContainText("Confermata");
});

test("lo staff rifiuta con un motivo, visibile al docente nello storico", async ({ page }) => {
  const day = requestDay(10);
  await login(page, "l.bianchi");
  await request(page, day, 6, "Esperienza sui gas");
  await logout(page);

  await login(page, "staff");
  await page.goto("/approvazioni");
  const card = page.getByRole("listitem").filter({ hasText: "Esperienza sui gas" });
  await card.getByRole("button", { name: /^Rifiuta/ }).click();
  await card.getByRole("button", { name: "Conferma rifiuto" }).click();
  await expect(card.getByRole("alert")).toContainText("Indica il motivo del rifiuto");
  await card.getByLabel("Motivo del rifiuto").fill("Tecnico assente quel giorno");
  await card.getByRole("button", { name: "Conferma rifiuto" }).click();
  await expect(page.getByText("Richiesta rifiutata.")).toBeVisible();
  await logout(page);

  await login(page, "l.bianchi");
  await page.goto("/prenotazioni?vista=storico");
  const item = page.getByRole("listitem").filter({ hasText: "Esperienza sui gas" });
  await expect(item).toContainText("Rifiutata");
  await expect(item).toContainText("Motivo: Tecnico assente quel giorno");
});

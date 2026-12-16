// Fase 2: disponibilità → prenotazione di due ore → elenco personale → annullamento.
import { expect, test, type Page } from "@playwright/test";
import { E2E_DEMO_PASSWORD } from "../../playwright.config";
import { addDays, closureOn, isoWeekday } from "../../lib/booking/calendar";
import { todayInRome } from "../../lib/dates";
import { CLOSURES } from "../../prisma/seed-data";

/** Un giorno feriale fra una e due settimane, fuori dalle chiusure e dai giorni con prenotazioni di esempio. */
function bookingDay(): string {
  let day = addDays(todayInRome(), 7);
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

test("il docente prenota due ore, le ritrova nelle sue prenotazioni e le annulla", async ({ page }) => {
  const day = bookingDay();
  await login(page, "g.verdi");

  await page.goto(`/disponibilita?data=${day}&ora=1`);
  await expect(page.getByRole("heading", { name: "Disponibilità" })).toBeVisible();
  // Aula riservata: niente pulsante per il docente.
  await expect(page.getByRole("link", { name: "Prenota Aula Magna" })).toHaveCount(0);
  await page.getByRole("link", { name: "Prenota Laboratorio Multimediale 1" }).click();

  await expect(page.getByRole("heading", { name: "Prenota Laboratorio Multimediale 1" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "1ª ora, 08:00" })).toBeChecked();
  // La casella è visivamente nascosta: si clicca il riquadro (label) come farebbe l'utente.
  await page.locator("label").filter({ has: page.getByRole("checkbox", { name: "2ª ora, 08:55" }) }).click();
  await expect(page.getByRole("checkbox", { name: "2ª ora, 08:55" })).toBeChecked();
  await page.getByLabel("Classe").selectOption({ label: "3A INF" });
  await page.getByLabel("Motivo").fill("Esercitazione di prova");
  await page.getByRole("button", { name: "Prenota 1ª–2ª ora" }).click();

  await expect(page).toHaveURL(/\/prenotazioni\?esito=creata$/);
  await expect(page.getByText("Prenotazione confermata.")).toBeVisible();
  const item = page.getByRole("listitem").filter({ hasText: "Laboratorio Multimediale 1" });
  await expect(item).toContainText("1ª–2ª ora");
  await expect(item).toContainText("3A INF — Esercitazione di prova");

  // L'aula ora risulta occupata per gli altri.
  await page.goto(`/disponibilita?data=${day}&ora=2`);
  await expect(page.getByRole("link", { name: "Prenota Laboratorio Multimediale 1" })).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Laboratorio Multimediale 1/ })).toContainText("Occupata");

  await page.goto("/prenotazioni");
  await item.getByRole("button", { name: /^Annulla/ }).click();
  await item.getByRole("button", { name: "Sì, annulla" }).click();
  await expect(page.getByText("Prenotazione annullata.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Laboratorio Multimediale 1" })).toHaveCount(0);

  await page.getByRole("link", { name: "Storico" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Laboratorio Multimediale 1" })).toContainText("Annullata");
});

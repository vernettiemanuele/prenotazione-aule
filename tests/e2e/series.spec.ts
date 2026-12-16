// Fase 3: ricorrente con un conflitto → riepilogo → creazione delle sole date libere → annullamento parziale.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { E2E_DEMO_PASSWORD } from "../../playwright.config";
import { addDays, closureOn, isoWeekday } from "../../lib/booking/calendar";
import { formatDateIt, todayInRome } from "../../lib/dates";
import { CLOSURES } from "../../prisma/seed-data";

const ROOM = "Laboratorio Elettrotecnica";

/** Prima data utile: un giorno feriale fra due e tre settimane, fuori dalle chiusure. */
function startDay(): string {
  let day = addDays(todayInRome(), 14);
  while (isoWeekday(day) > 5 || closureOn(CLOSURES, day)) day = addDays(day, 1);
  return day;
}

/** Prossima data della serie (stesso giorno della settimana) non in chiusura. */
function nextOpen(day: string): string {
  let next = addDays(day, 7);
  while (closureOn(CLOSURES, next)) next = addDays(next, 7);
  return next;
}

async function loginAs(browser: Browser, username: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/login");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(E2E_DEMO_PASSWORD);
  await page.getByRole("button", { name: "Accedi" }).click();
  await expect(page).toHaveURL(/\/disponibilita$/);
  return page;
}

async function fillCommon(page: Page) {
  await page.getByLabel("Classe").selectOption({ label: "4A INF" });
  await page.getByLabel("Motivo").fill("Laboratorio settimanale");
}

test("ricorrente con un conflitto: si creano solo le date libere, poi se ne annulla una", async ({ browser }) => {
  const first = startDay();
  const second = nextOpen(first);
  const end = nextOpen(nextOpen(second)); // 4 date aperte, più eventuali chiusure saltate

  // Laura Bianchi occupa la seconda data.
  const bianchi = await loginAs(browser, "l.bianchi");
  await bianchi.goto(`/prenota?aula=${await roomId(bianchi)}&data=${second}&ora=6`);
  await fillCommon(bianchi);
  await bianchi.getByRole("button", { name: "Prenota 6ª ora" }).click();
  await expect(bianchi).toHaveURL(/esito=creata/);

  // Mario Rossi prova la serie sulla stessa ora.
  const rossi = await loginAs(browser, "m.rossi");
  await rossi.goto(`/prenota?aula=${await roomId(rossi)}&data=${first}&ora=6`);
  await rossi.getByLabel("Ripeti ogni settimana").check();
  await rossi.getByLabel("Fino al").fill(end);
  await fillCommon(rossi);
  await rossi.getByRole("button", { name: "Verifica le date" }).click();

  const summary = rossi.getByRole("region", { name: /occorrenze/ });
  await expect(summary.getByRole("heading", { level: 2 })).toHaveText("4 occorrenze, 3 libere, 1 in conflitto");
  await expect(summary).toContainText(`${formatDateIt(second)} — 6ª ora: prenotata da Laura Bianchi`);
  await summary.getByRole("button", { name: "Crea solo le 3 date libere" }).click();

  await expect(rossi).toHaveURL(/esito=serie/);
  await expect(rossi.getByText("Prenotazione ricorrente confermata: 3 date (1 data in conflitto saltata).")).toBeVisible();
  const card = rossi.getByRole("listitem").filter({ hasText: ROOM }).filter({ hasText: "fino al" });
  await expect(card).toContainText("ancora 3 date");

  // Annulla solo la prima data: la serie resta con 2 date.
  await card.getByText("Mostra le date (3)").click();
  await card.getByRole("button", { name: `Annulla solo ${formatDateIt(first)}` }).click();
  await card.getByRole("button", { name: "Sì, annulla" }).click();
  await expect(rossi.getByText("Annullamento eseguito.")).toBeVisible();
  await expect(rossi.getByRole("listitem").filter({ hasText: ROOM }).filter({ hasText: "fino al" })).toContainText(
    "ancora 2 date",
  );
});

async function roomId(page: Page): Promise<string> {
  await page.goto("/disponibilita");
  const href = await page.getByRole("link", { name: `Prenota ${ROOM}` }).first().getAttribute("href");
  return new URL(href!, "http://x").searchParams.get("aula")!;
}

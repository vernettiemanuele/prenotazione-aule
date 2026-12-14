// Fase 1: login, cambio password obbligatorio, controllo dei ruoli sulle pagine.
import { expect, test, type Page } from "@playwright/test";
import { E2E_ADMIN_PASSWORD, E2E_DEMO_PASSWORD } from "../../playwright.config";

async function login(page: Page, username: string, password: string) {
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Accedi" }).click();
}

test("senza login si viene mandati alla pagina di accesso", async ({ page }) => {
  await page.goto("/prenotazioni");
  await expect(page).toHaveURL(/\/login\?callbackUrl=%2Fprenotazioni/);
  await expect(page.getByRole("heading", { name: "Prenotazione aule" })).toBeVisible();
});

test("credenziali errate mostrano un messaggio chiaro", async ({ page }) => {
  await page.goto("/login");
  await login(page, "m.rossi", "password-sbagliata");
  // (Next aggiunge un proprio elemento role="alert" vuoto per gli annunci di navigazione.)
  await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveText("Username o password non corretti.");
});

test("il docente accede, vede il proprio menu e riceve 403 sulle pagine riservate", async ({ page }) => {
  await page.goto("/login");
  await login(page, "m.rossi", E2E_DEMO_PASSWORD);

  await expect(page).toHaveURL(/\/disponibilita$/);
  await expect(page.getByText("Mario Rossi")).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Menu principale" });
  await expect(menu.getByRole("link", { name: "Le mie prenotazioni" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Amministrazione" })).toHaveCount(0);
  await expect(menu.getByRole("link", { name: "Approvazioni" })).toHaveCount(0);

  for (const path of ["/admin", "/approvazioni", "/orario"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(403);
    await expect(page.getByRole("heading", { name: "Accesso non consentito" })).toBeVisible();
  }

  await page.getByRole("button", { name: "Esci" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/disponibilita");
  await expect(page).toHaveURL(/\/login/);
});

test("il cookie di sessione è HttpOnly, SameSite=Lax e si rinnova a ogni richiesta (scadenza per inattività)", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  await login(page, "g.verdi", E2E_DEMO_PASSWORD);
  await expect(page).toHaveURL(/\/disponibilita$/);

  const sessionCookie = async () => (await context.cookies()).find((c) => c.name.endsWith("authjs.session-token"));
  const first = await sessionCookie();
  expect(first).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  // Scadenza a 8 ore dall'ultima attività (tolleranza di un minuto).
  expect(Math.abs(first!.expires - (Date.now() / 1000 + 8 * 3600))).toBeLessThan(60);

  await page.waitForTimeout(2_000);
  await page.goto("/prenotazioni");
  const renewed = await sessionCookie();
  expect(renewed!.expires).toBeGreaterThan(first!.expires);
});

test("lo staff accede alle approvazioni ma non all'amministrazione", async ({ page }) => {
  await page.goto("/login");
  await login(page, "staff", E2E_DEMO_PASSWORD);
  await expect(page).toHaveURL(/\/disponibilita$/);

  expect((await page.goto("/approvazioni"))?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Richieste in attesa" })).toBeVisible();
  expect((await page.goto("/admin"))?.status()).toBe(403);
});

test("dopo il login si torna alla pagina richiesta", async ({ page }) => {
  await page.goto("/prenotazioni");
  await login(page, "l.bianchi", E2E_DEMO_PASSWORD);
  await expect(page).toHaveURL(/\/prenotazioni$/);
});

test("l'admin deve cambiare la password al primo accesso, poi accede all'amministrazione", async ({ page }) => {
  await page.goto("/login");
  await login(page, "admin", E2E_ADMIN_PASSWORD);

  await expect(page).toHaveURL(/\/cambio-password$/);
  // Finché non cambia la password, le altre pagine lo riportano qui.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/cambio-password$/);

  await page.getByLabel("Password attuale").fill(E2E_ADMIN_PASSWORD);
  await page.getByLabel("Nuova password", { exact: true }).fill("corta");
  await page.getByLabel("Ripeti la nuova password").fill("corta");
  await page.getByRole("button", { name: "Cambia password" }).click();
  await expect(page.getByText("La nuova password deve avere almeno 10 caratteri")).toBeVisible();

  const newPassword = "nuova-password-admin-sicura";
  await page.getByLabel("Password attuale").fill(E2E_ADMIN_PASSWORD);
  await page.getByLabel("Nuova password", { exact: true }).fill(newPassword);
  await page.getByLabel("Ripeti la nuova password").fill(newPassword);
  await page.getByRole("button", { name: "Cambia password" }).click();

  await expect(page).toHaveURL(/\/disponibilita\?password=aggiornata$/);
  await expect(page.getByText("Password aggiornata.")).toBeVisible();

  const response = await page.goto("/admin");
  expect(response?.status()).toBe(200);
  await expect(page.getByText("Aule attive")).toBeVisible();
  await expect(page.getByText("84", { exact: true })).toBeVisible();
});

import { expect, type Page } from "@playwright/test";

let sessionCookie: { name: string; value: string; domain: string; path: string } | undefined;

/** Signs in once per run and reuses the cookie (the login form allows 5 tries a minute per IP). */
export async function login(page: Page) {
  if (sessionCookie) {
    await page.context().addCookies([sessionCookie]);
    await page.goto("/b62125458");
    if (page.url().endsWith("/b62125458")) return;
  }
  const password = process.env.E2E_ADMIN_PASSWORD;
  if (!password) throw new Error("Set E2E_ADMIN_PASSWORD");
  await page.goto("/b62125458/login");
  await page.getByLabel("Username").fill(process.env.E2E_ADMIN_USERNAME ?? "owner");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/b62125458$/);
  const c = (await page.context().cookies()).find((c) => c.name === "mf_admin");
  if (c) sessionCookie = { name: c.name, value: c.value, domain: c.domain, path: c.path };
}

/** Adds a TMDB title through the dashboard and returns its admin id. */
export async function addTitle(page: Page, query: string, year: string, tmdbId: number) {
  await page.goto("/b62125458/titles/new");
  await page.getByLabel("Title").fill(query);
  await page.getByLabel("Year").fill(year);
  await page.getByRole("button", { name: "Search TMDB" }).click();
  const row = page.locator("li", { hasText: `TMDB ${tmdbId}` });
  await row.getByRole("button", { name: "Add" }).click();
  await expect(page).toHaveURL(/\/b62125458\/titles\/\d+$/);
  return Number(page.url().split("/").pop());
}

export async function api(page: Page, path: string, body: unknown = {}) {
  return page.request.post(path, { data: body, headers: { Origin: "http://localhost:3100" } });
}

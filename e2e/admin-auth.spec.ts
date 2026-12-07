import { expect, test } from "@playwright/test";

// AC-13: admin pages and routes are locked without a session.
test("admin pages redirect and admin APIs return 401 without a session", async ({ page, request }) => {
  await page.goto("/b62125458");
  await expect(page).toHaveURL(/\/b62125458\/login\?next=%2Fb62125458$/);
  const res = await request.get("/api/admin/health");
  expect(res.status()).toBe(401);
});

test("wrong password is refused", async ({ page }) => {
  await page.goto("/b62125458/login");
  await page.getByLabel("Username").fill("owner");
  await page.getByLabel("Password").fill("definitely-wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Wrong" })).toHaveText("Wrong username or password.");
});

test("admin signs in, sees the library, signs out", async ({ page }) => {
  const password = process.env.E2E_ADMIN_PASSWORD;
  test.skip(!password, "set E2E_ADMIN_PASSWORD");
  await page.goto("/b62125458");
  await page.getByLabel("Username").fill(process.env.E2E_ADMIN_USERNAME ?? "owner");
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/b62125458$/);
  await expect(page.getByText("R2 storage used")).toBeVisible();

  const cookie = (await page.context().cookies()).find((c) => c.name === "mf_admin");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Strict");

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/b62125458\/login$/);
  await page.goto("/b62125458");
  await expect(page).toHaveURL(/\/b62125458\/login/);
});

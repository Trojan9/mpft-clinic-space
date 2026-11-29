import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn, USERS } from "./helpers";

// WCAG 2.2 A and AA, checked in a real browser so colour contrast is included.
async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
}

test.describe("Accessibility (axe-core, WCAG 2.2 AA)", () => {
  test("sign in page", async ({ page }) => {
    await page.goto("/sign-in");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expectAccessible(page);
  });

  test("requester pages", async ({ page }) => {
    await signIn(page, USERS.requester);
    await expectAccessible(page);
    await page.goto("/requests/new");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Continue" }).click();
    await expectAccessible(page);
  });

  test("administrator pages", async ({ page }) => {
    await signIn(page, USERS.admin);
    await expectAccessible(page);
    await page.getByRole("button", { name: /All/ }).click();
    await page.getByRole("table").getByRole("link").first().click();
    await expect(page.getByRole("heading", { name: /review request/i })).toBeVisible();
    await expectAccessible(page);
  });

  test("accessibility statement and cookies pages", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("contentinfo").getByRole("link", { name: "Accessibility statement" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Accessibility statement for MPFT Clinic Space" })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole("contentinfo").getByRole("link", { name: "Cookies" }).click();
    await expect(page.getByRole("table", { name: "Strictly necessary cookies" })).toBeVisible();
    await expectAccessible(page);
  });

  test("signed-in API responses tell the browser when the session ends", async ({ page }) => {
    await signIn(page, USERS.requester);
    const response = await page.request.get("/api/auth/me");
    expect(response.ok()).toBe(true);
    const endsAt = Date.parse(response.headers()["x-session-expires"] ?? "");
    const minutesLeft = (endsAt - Date.parse(response.headers()["date"] ?? "")) / 60_000;
    expect(minutesLeft).toBeGreaterThan(29);
    expect(minutesLeft).toBeLessThanOrEqual(30.1); // The Date header is whole seconds.
  });

  test("keyboard users can skip to the main content", async ({ page }) => {
    await page.goto("/sign-in");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#maincontent")).toBeFocused();
  });
});

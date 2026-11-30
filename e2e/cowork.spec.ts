import { expect, test, type Browser, type Page } from "@playwright/test";
import { cleanup } from "./db";

const stamp = String(Date.now()).slice(-6);

test.describe.configure({ mode: "serial" });
test.afterAll(async () => {
  await cleanup();
});

const login = async (page: Page, who: string) => {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(`${who}@coworking.demo`);
  await page.getByLabel("Password").fill("demo1234");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/en\/admin$/);
};
const newPage = async (browser: Browser) => (await browser.newContext()).newPage();
const nextWeekday = (weekday: number, min: number) => {
  const d = new Date(Date.now() + min * 86_400_000);
  while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

test("public site: languages, SEO files, structured data and plans", async ({ page, request }) => {
  await page.goto("/nl");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Betaal voor de dagen");
  await page.goto("/fr");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Payez les jours");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /*/pass/");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/en/pass");
  expect(sitemap).not.toContain("/thanks");
  expect((await request.get("/en/pass/not-a-real-token")).status()).toBe(404);
  await page.goto("/en");
  expect(await page.locator('script[type="application/ld+json"]').first().textContent()).toContain("LocalBusiness");
  await page.goto("/en/plans");
  await expect(page.getByTestId("plan")).toHaveCount(4);
  await expect(page.locator('[data-code="DAY_PASS"] [data-testid=plan-price]')).toHaveText("€25");
  await expect(page.locator('[data-code="HOT_DESK"] [data-testid=plan-price]')).toHaveText("€229");
});

test("the recommender picks the cheapest plan for the days a month", async ({ page }) => {
  await page.goto("/en/plans");
  await page.getByTestId("rec-days").fill("1");
  await expect(page.getByTestId("rec-best")).toHaveAttribute("data-plan", "DAY_PASS");
  await expect(page.getByTestId("rec-best")).toContainText("€25");
  await page.getByTestId("rec-days").fill("3");
  await expect(page.getByTestId("rec-best")).toHaveAttribute("data-plan", "FLEX_10");
  await expect(page.getByTestId("rec-best")).toContainText("€63.33");
  await page.getByTestId("rec-days").fill("12");
  await expect(page.getByTestId("rec-best")).toHaveAttribute("data-plan", "HOT_DESK");
  await expect(page.getByTestId("rec-best")).toContainText("€229");
  await expect(page.getByTestId("rec-owndesk")).toHaveCount(0);
  await page.getByTestId("rec-days").fill("20");
  await expect(page.getByTestId("rec-owndesk")).toBeVisible();
  await expect(page.getByTestId("rec-breakeven")).toContainText("10 days");
  await page.getByTestId("rec-days").fill("0");
  await expect(page.getByTestId("rec-invalid")).toBeVisible();
});

test("tours: one visitor per hour, a cancelled tour frees its hour again", async ({ page, browser }) => {
  const day = nextWeekday(2, 6); // a Tuesday
  await page.goto("/en/tour");
  await page.getByTestId("tour-day").fill(day);
  await page.getByTestId("tour-show").click();
  const before = await page.getByTestId("tour-slot").count();
  expect(before).toBe(6);
  const first = page.getByTestId("tour-slot").first();
  const iso = await first.getAttribute("value");
  await page.getByLabel("Full name").fill(`E2E Visitor ${stamp}`);
  await page.getByLabel("Email").fill(`visitor-${stamp}@e2e.example`);
  await page.getByLabel("Phone").fill("+32 470 12 34 56");
  await page.getByTestId("tour-submit").click();
  await expect(page).toHaveURL(/\/tour\/thanks/);
  await expect(page.getByTestId("thanks-text")).toContainText("See you on");
  // the hour is gone for the next visitor
  await page.goto(`/en/tour?d=${day}`);
  await expect(page.getByTestId("tour-slot")).toHaveCount(before - 1);
  await expect(page.locator(`[data-testid=tour-slot][value="${iso}"]`)).toHaveCount(0);
  // a bot is refused
  await page.getByLabel("Full name").fill("E2E Bot");
  await page.getByLabel("Email").fill(`bot-${stamp}@e2e.example`);
  await page.getByLabel("Phone").fill("+32 470 12 34 56");
  await page.evaluate(() => ((document.getElementById("website") as HTMLInputElement).value = "http://spam.example"));
  await page.getByTestId("tour-submit").click();
  await expect(page.getByTestId("tour-error")).toContainText("spam");
  // the host cancels the tour: the hour comes back
  const staff = await newPage(browser);
  await login(staff, "host");
  await staff.goto("/en/admin/tours");
  const row = staff.getByTestId("tour-row").filter({ hasText: `E2E Visitor ${stamp}` });
  await expect(row).toHaveAttribute("data-status", "BOOKED");
  await row.getByTestId("to-DONE").click();
  await expect(staff.getByTestId("flash-error")).toContainText("only possible once it has started");
  await staff.getByTestId("tour-row").filter({ hasText: `E2E Visitor ${stamp}` }).getByTestId("to-CANCELLED").click();
  await expect(staff.getByTestId("tour-row").filter({ hasText: `E2E Visitor ${stamp}` })).toHaveAttribute("data-status", "CANCELLED");
  await page.goto(`/en/tour?d=${day}`);
  await expect(page.getByTestId("tour-slot")).toHaveCount(before);
});

test("day passes: the desks left change with each booking, one pass per person and day, free cancellation gives the desk back", async ({ page, browser }) => {
  const day = nextWeekday(4, 8); // a Thursday
  await page.goto("/en/pass");
  await page.getByTestId("pass-day").fill(day);
  await page.getByTestId("pass-check").click();
  const left = Number(await page.getByTestId("pass-left").getAttribute("data-left"));
  expect(left).toBeGreaterThan(0);
  await page.getByLabel("Full name").fill(`E2E Guest ${stamp}`);
  await page.getByLabel("Email").fill(`guest-${stamp}@e2e.example`);
  await page.getByTestId("pass-submit").click();
  await expect(page).toHaveURL(/\/pass\/[\w-]+\?new=1/);
  const url = page.url().split("?")[0];
  await expect(page.getByTestId("pass-status")).toHaveAttribute("data-status", "BOOKED");
  await expect(page.getByTestId("now-cancel")).toContainText("free");
  // one fewer desk for everyone
  const other = await newPage(browser);
  await other.goto(`/en/pass?d=${day}`);
  await expect(other.getByTestId("pass-left")).toHaveAttribute("data-left", String(left - 1));
  // the same person cannot book the day twice
  await other.getByLabel("Full name").fill(`E2E Guest ${stamp}`);
  await other.getByLabel("Email").fill(`GUEST-${stamp}@e2e.example`);
  await other.getByTestId("pass-submit").click();
  await expect(other.getByTestId("pass-error")).toContainText("already have a day pass");
  // the host sees the capacity
  const staff = await newPage(browser);
  await login(staff, "host");
  await staff.goto("/en/admin/passes");
  await expect(staff.getByTestId("capacity-today")).toContainText("hot desk members");
  await expect(staff.getByTestId("pass-row").filter({ hasText: `E2E Guest ${stamp}` })).toHaveAttribute("data-status", "BOOKED");
  // cancelling is free more than a day ahead and gives the desk back
  await page.goto(url);
  await page.getByTestId("pass-cancel").click();
  await expect(page.getByTestId("flash-ok")).toContainText("Nothing is due");
  await expect(page.getByTestId("pass-status")).toHaveAttribute("data-status", "CANCELLED");
  await other.goto(`/en/pass?d=${day}`);
  await expect(other.getByTestId("pass-left")).toHaveAttribute("data-left", String(left));
  // a weekend day is refused
  await other.goto(`/en/pass?d=${nextWeekday(6, 8)}`);
  await expect(other.getByTestId("pass-bad")).toBeVisible();
});

test("the owner adds a member and edits a plan; staff cannot; a message reaches the inbox", async ({ page, browser }) => {
  const desk = await newPage(browser);
  await login(desk, "host");
  await desk.goto("/en/admin/members");
  await expect(desk).toHaveURL(/forbidden=1/);

  await login(page, "owner");
  await page.goto("/en/admin/members");
  await page.locator("#newmb-name").fill(`E2E Member ${stamp}`);
  await page.locator("#newmb-email").fill(`member-${stamp}@e2e.example`);
  await page.locator("#newmb-plan").selectOption("HOT_DESK");
  await page.getByTestId("newmb-submit").click();
  await expect(page.locator(`[data-testid=member-row][data-name="E2E Member ${stamp}"]`)).toHaveCount(1);
  await page.goto("/en/admin/plans");
  const ded = page.locator('[data-testid=plan-row][data-code="DEDICATED"]');
  const perks = await ded.getByLabel("Perks, English (one per line)").inputValue();
  await ded.getByLabel("Perks, English (one per line)").fill(`${perks}\nE2E perk ${stamp}`);
  await ded.getByTestId("plan-save").click();
  await expect(page.getByTestId("flash-ok")).toBeVisible();
  const visitor = await newPage(browser);
  await visitor.goto("/en/plans");
  await expect(visitor.locator('[data-testid=plan][data-code="DEDICATED"]')).toContainText(`E2E perk ${stamp}`);

  await visitor.goto("/en/contact");
  await visitor.getByLabel("Your name").fill(`E2E Asker ${stamp}`);
  await visitor.getByLabel("Email").fill(`asker-${stamp}@e2e.example`);
  await visitor.getByLabel("Topic").fill("Private office");
  await visitor.getByLabel("Your message").fill("Do you have a private office for four people?");
  await visitor.getByTestId("contact-submit").click();
  await expect(visitor).toHaveURL(/\/contact\/thanks/);
  await page.goto("/en/admin/messages");
  const msg = page.getByTestId("message-row").filter({ hasText: `E2E Asker ${stamp}` });
  await expect(msg).toHaveAttribute("data-handled", "0");
  await msg.getByTestId("toggle-message").click();
  await expect(page.getByTestId("message-row").filter({ hasText: `E2E Asker ${stamp}` })).toHaveAttribute("data-handled", "1");
});

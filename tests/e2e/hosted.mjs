import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { withAccount } from "./account.mjs";
import { testReports } from "./reports.mjs";

const origin = process.argv[2];
assert.match(origin, /^https:\/\/matchwise-preview-[a-z0-9]{9}-ashifrzas-projects\.vercel\.app$/);
const live = process.argv.includes("--one-analysis");
let stage = "Vercel sign-in";
const browser = await chromium.launch({ channel: process.env.E2E_BROWSER || "msedge", headless: false });

try {
  // The owner signs in to Vercel manually. Do not record screens or persist browser state.
  // The sample PDF is created in another tab of the same isolated test context.
  const context = await browser.newContext({ viewport: { width: 1340, height: 840 } });
  const page = await context.newPage();
  page.setDefaultTimeout(40000);
  await page.goto(origin, { waitUntil: "commit" });
  console.log("WAIT Complete Vercel sign-in in the isolated browser.");
  await page.waitForURL(url => url.origin === origin && url.pathname === "/" && !url.search,
    { timeout: 600000, waitUntil: "domcontentloaded" });
  await page.locator(".landing-page").waitFor();
  console.log("PASS Protected landing page");
  const errors = [];
  page.on("pageerror", () => { if (page.url().startsWith(origin + "/")) errors.push("page error"); });
  stage = "App authentication and security headers";
  const login = await page.goto(origin + "/login");
  assert.equal(login.status(), 200);
  assert.equal(login.headers()["x-frame-options"], "DENY");
  assert.match(login.headers()["content-security-policy"], /frame-ancestors 'none'/);
  assert.ok(login.headers()["strict-transport-security"]);
  const exportStatus = async () => {
    const response = await page.request.get(origin + "/api/history/export", { maxRedirects: 0 });
    return response.status();
  };
  assert.equal(await exportStatus(), 401);
  await page.goto(origin + "/dashboard");
  await page.waitForURL(url => url.origin === origin && url.pathname === "/login" &&
    url.searchParams.get("next") === "/dashboard");
  console.log("PASS App headers, protected dashboard and private export");
  // Load secrets only in the test process, after the browser has started.
  process.loadEnvFile(".env.local");
  stage = "Disposable account";
  await withAccount(async ({ client, user, password }) => {
    stage = "Matchwise sign-in";
    const form = page.locator(".auth-form");
    await form.waitFor();
    assert.equal(new URL(page.url()).origin, origin);
    await form.locator('[name="email"]').fill(user.email);
    await form.locator('[name="password"]').fill(password);
    await form.locator("button").click();
    await page.waitForURL(origin + "/dashboard");
    await page.locator(".usage-card").waitFor();
    assert.match(await page.locator(".usage-card").innerText(), /0 of 5 used/i);
    console.log("PASS Sign-in and fresh Free dashboard");
    for (const route of ["history", "billing", "settings", "analyze"]) {
      stage = "Workspace " + route;
      const response = await page.goto(origin + "/" + route);
      assert.equal(response.status(), 200);
      await page.locator("main h1").first().waitFor();
      assert.equal(page.url(), origin + "/" + route);
      assert.match(response.headers()["cache-control"], /no-store|private/);
      for (const width of [360, 1340]) {
        await page.setViewportSize({ width, height: 840 });
        await page.evaluate(() => document.fonts.ready);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      console.log("PASS", route, "private response and layout");
    }
    if (live) {
      const check = async (name, run) => {
        stage = name;
        await run();
        console.log("PASS", name);
      };
      await testReports({ page, client, user, origin, check, singleReport: true });
    }
    stage = "Sign-out";
    await page.goto(origin + "/settings");
    await page.locator(".signout-button").click();
    await page.waitForURL(origin + "/login?message=signed-out");
    assert.equal(await exportStatus(), 401);
    console.log("PASS Sign out and private export");
  });
  stage = "Page runtime";
  assert.equal(errors.length, 0);
  console.log("PASS Hosted preview");
} catch (error) {
  // Omit URLs, provider responses, the temporary user and form data.
  const status = [error.actual, error.expected].every(Number.isInteger)
    ? [error.actual, error.expected] : [];
  console.error("FAIL", stage, error.name, error.stack?.match(/(hosted|reports|account)\.mjs:\d+/)?.[0] || "", ...status);
  process.exitCode = 1;
} finally {
  await browser.close();
}

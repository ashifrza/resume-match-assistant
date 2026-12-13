import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { testReports } from "./reports.mjs";
import { testBilling } from "./billing.mjs";

const env = process.env;
const origin = "http://localhost:3000";
const webhookSecret = "whsec_" + randomUUID();
const live = process.argv.includes("--live");
const filesOnly = process.argv.includes("--files");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const failures = [];

async function check(name, run) {
  const before = failures.length;
  try {
    await run();
    if (before === failures.length) console.log("PASS", name);
  } catch (error) {
    // Never include provider request headers, signed links or the browser's cookies.
    const reason = error instanceof assert.AssertionError ? error.message.split("\n")[0]
      : error.code || error.name;
    console.error("FAIL", name, reason, error.stack?.split("\n").find(line => line.includes("tests/e2e/"))?.trim() || "");
    failures.push(name);
  }
}

async function withAccount(run) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const admin = createClient(url, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, options);
  const client = createClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  const email = "matchwise-e2e-" + randomUUID() + "@example.com";
  const password = randomUUID() + "Aa9!";
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) throw created.error;
  const user = created.data.user;
  assert.equal(user.email, email);
  try {
    const session = await client.auth.signInWithPassword({ email, password });
    if (session.error) throw session.error;
    assert.equal(session.data.user.id, user.id);
    await run({ client, user, password });
  } finally {
    // Only the UUID returned by this run's successful createUser may be removed.
    const result = await admin.auth.admin.deleteUser(user.id);
    if (result.error) throw result.error;
    console.log("CLEANUP temporary Supabase account and its data");
  }
}

async function publicChecks(page) {
  await page.goto(origin + "/dashboard");
  await page.waitForURL("**/login?next=**");
  await page.locator("input[name=email]").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("next"), "/dashboard");
  const request = page.request;
  assert.equal((await request.get(origin + "/api/history/export")).status(), 401);
  assert.equal((await request.post(origin + "/api/resume/parse")).status(), 401);
  const invalid = await request.post(origin + "/api/stripe/webhook", {
    data: "{}", headers: { "stripe-signature": "invalid" },
  });
  assert.equal(invalid.status(), 400);
  for (const endpoint of ["checkout", "portal"]) {
    const response = await request.post(origin + "/api/billing/" + endpoint, {
      maxRedirects: 0, headers: { origin },
    });
    assert.equal(response.status(), 303);
    assert.ok(response.headers().location.endsWith("sign-in-required"), "Expected sign-in redirect");
  }
}

async function runSuite(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.name));
  await check("Signed-out routes and webhook signature checks", () => publicChecks(page));
  if (!live && !filesOnly) {
    console.log("SKIP signed-in tests. Use --files or --live with a test project.");
    return;
  }
  await withAccount(async ({ client, user, password }) => {
    await page.goto(origin + "/login?next=%2Fdashboard");
    await page.locator('[name="email"]').fill(user.email);
    await page.locator('[name="password"]').fill(password);
    await page.locator(".auth-form button").click();
    await page.waitForURL(origin + "/dashboard");
    await page.locator(".usage-card").waitFor();
    assert.match(await page.locator(".usage-card").innerText(), /0 of 5 used/i);
    console.log("PASS Sign-in and fresh Free dashboard");
    const suite = { page, client, origin, user, webhookSecret, check, filesOnly };
    await check("Report workflow", () => testReports(suite));
    if (live) await check("Billing workflow", () => testBilling(suite));
    await check("Sign out and return to a protected page", async () => {
      await page.goto(origin + "/settings");
      await page.locator(".signout-button").click();
      await page.waitForURL("**/login?message=signed-out");
      await page.goto(origin + "/history");
      await page.waitForURL("**/login?next=**");
    });
  });
  assert.equal(errors.length, 0, "Browser runtime errors: " + errors.join(", "));
}

async function main() {
  assert.ok(!(filesOnly && live), "Choose either --files or --live");
  assert.equal(env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, ""), origin);
  assert.ok(env.STRIPE_SECRET_KEY?.startsWith("sk_test_"), "Test Stripe key required");
  // Keep the test signing secret local to this child server. Never attach to an existing server.
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...env, STRIPE_WEBHOOK_SECRET: webhookSecret },
  });
  let browser;
  try {
    let ready = false;
    server.stdout.on("data", chunk => { if (String(chunk).includes("Ready in")) ready = true; });
    server.stderr.resume();
    for (let i = 0; !ready && i < 150 && server.exitCode === null; i++) await delay(200);
    assert.ok(ready, "Cannot start the test server. Run pnpm build and free port 3000 first.");
    browser = await chromium.launch({ channel: env.E2E_BROWSER || "chrome" });
    await runSuite(browser);
  } finally {
    server.kill();
    await browser?.close();
  }
}

await check("Production browser run", main);
if (failures.length) process.exitCode = 1;

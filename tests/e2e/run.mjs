import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { randomInt, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { createClient } from "@supabase/supabase-js";
import { testReports } from "./reports.mjs";
import { testLiveReportTool } from "./rewrite-live.mjs";
import { testBilling, testRenewal } from "./billing.mjs";
import { testIsolation } from "./isolation.mjs";
import { testAuth } from "./auth.mjs";
import { testOcr } from "./ocr.mjs";
import { withAccount } from "./account.mjs";

const env = process.env;
// Keep browser, API requests and the server on one isolated IPv4 listener.
const port = String(randomInt(38000, 46000));
const origin = "http://127.0.0.1:" + port;
// Billing validates the public URL embedded at build time, independent of the test port.
const appOrigin = "http://localhost:3000";
const webhookSecret = "whsec_" + randomUUID();
const live = process.argv.includes("--live");
const filesOnly = process.argv.includes("--files");
const ocrOnly = process.argv.includes("--ocr");
const journey = process.argv.includes("--journey");
const rewriteLive = process.argv.includes("--rewrite-live");
const letterLive = process.argv.includes("--letter-live");
const billingOnly = process.argv.includes("--billing");
const isolation = process.argv.includes("--isolation");
const authOnly = process.argv.includes("--auth");
const signedInModes = [filesOnly, live, isolation, authOnly, ocrOnly, billingOnly, journey, rewriteLive, letterLive].filter(Boolean);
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
    console.error("FAIL", name, reason, error.stack?.split("\n").find(line => line.replaceAll("\\", "/").includes("tests/e2e/"))?.trim() || "");
    failures.push(name);
  }
}

async function publicChecks(page) {
  const landing = await page.goto(origin, { waitUntil: "domcontentloaded", timeout: 60000 });
  const headers = landing.headers();
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["referrer-policy"], "strict-origin");
  assert.match(headers["permissions-policy"], /camera=\(\)/);
  assert.match(headers["content-security-policy"], /frame-ancestors 'none'/);
  assert.doesNotMatch(headers["content-security-policy"], /unsafe-eval/);
  assert.equal(headers["x-powered-by"], undefined);
  await page.locator("html.light, html.dark").waitFor();
  await page.getByRole("navigation", { name: "Footer" }).getByText("Privacy").click();
  await page.waitForURL(origin + "/help#privacy");
  for (const topic of ["privacy", "terms", "refunds", "contact"]) {
    await page.locator("#" + topic + " h2").waitFor();
  }
  await page.getByRole("button", { name: "Choose appearance" }).click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await page.locator("html.dark").waitFor();
  await page.reload();
  await page.locator("html.dark").waitFor();
  await page.getByRole("button", { name: "Choose appearance" }).click();
  await page.getByRole("button", { name: "System", exact: true }).click();
  await page.locator("html.light").waitFor();
  await page.goto(origin + "/dashboard");
  await page.waitForURL("**/login?next=**");
  await page.locator("input[name=email]").waitFor();
  assert.equal(new URL(page.url()).searchParams.get("next"), "/dashboard");
  const request = page.request;
  assert.equal((await request.get(origin + "/api/history/export")).status(), 401);
  assert.equal((await request.post(origin + "/api/resume/parse")).status(), 401);
  const invalid = await request.post(origin + "/api/stripe/webhook?probe=private-test-marker", {
    data: "private-test-marker", headers: { "stripe-signature": "private-test-marker" },
  });
  assert.equal(invalid.status(), 400);
  const foreign = await request.post(origin + "/api/billing/razorpay?action=checkout", {
    headers: { origin: "https://example.com" }, maxRedirects: 0,
  });
  assert.equal(foreign.status(), 403);
  const webhook = await request.post(origin + "/api/razorpay/webhook", { data: "private-test-marker" });
  assert.ok([400, 503].includes(webhook.status()), "Unsigned Razorpay webhook must fail closed");
  for (const endpoint of ["checkout", "portal"]) {
    const response = await request.post(origin + "/api/billing/" + endpoint, {
      maxRedirects: 0, headers: { origin: appOrigin },
    });
    assert.equal(response.status(), 303);
    assert.ok(response.headers().location.endsWith("sign-in-required"), "Expected sign-in redirect");
  }
}

async function runSuite(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, colorScheme: "light" });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.name));
  page.on("console", message => {
    if (message.type() === "error" && /content security policy/i.test(message.text())) errors.push("CSP");
  });
  await check("Signed-out routes and webhook signature checks", () => publicChecks(page));
  assert.equal(errors.length, 0, "Public page errors: " + errors.join(", "));
  if (authOnly) {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, options);
    await testAuth({ page, origin, admin });
    assert.equal(errors.length, 0, "Browser runtime errors: " + errors.join(", "));
    return;
  }
  if (!signedInModes.length) {
    console.log("SKIP signed-in tests. Use --auth, --files, --ocr, --journey, --rewrite-live, --letter-live, --billing, --isolation or --live with a test project.");
    return;
  }
  await withAccount(async account => {
    const { client, user, password } = account;
    await page.goto(origin + "/login?next=%2Fdashboard");
    await page.locator('[name="email"]').fill(user.email);
    await page.locator('[name="password"]').fill(password);
    await page.locator(".auth-form button").click();
    await page.waitForURL(origin + "/dashboard");
    await page.locator(".usage-card").waitFor();
    assert.match(await page.locator(".usage-card").innerText(), /0 of 5 used/i);
    console.log("PASS Sign-in and fresh Free dashboard");
    if (rewriteLive || letterLive) {
      await check(letterLive ? "Live Gemini cover letter" : "Live Gemini rewrite",
        () => testLiveReportTool({ page, origin, client, user, letterLive }));
      return;
    }
    if (ocrOnly) {
      await testOcr({ page, origin, client });
      return;
    }
    if (isolation) {
      await withAccount(other => testIsolation({ page, origin, account, other }));
      return;
    }
    const suite = { page, client, origin, appOrigin, user, webhookSecret, check, filesOnly, journey };
    if (!billingOnly) await check("Report workflow", () => testReports(suite));
    if (live || billingOnly) await check("Billing workflow", () => testBilling(suite));
    if (billingOnly) {
      const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY, options);
      await check("Stripe renewal", () => withAccount(other => testRenewal(suite, admin, other)));
    }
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
  assert.ok(signedInModes.length <= 1, "Choose one signed-in test mode");
  if (rewriteLive || letterLive) assert.ok(env.GEMINI_API_KEY?.trim(), "A Gemini key is required for live report tests");
  assert.equal(env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, ""), appOrigin);
  assert.ok(env.STRIPE_SECRET_KEY?.startsWith("sk_test_"), "Test Stripe key required");
  // Keep the test signing secret local to this child server. Never attach to an existing server.
  const preload = authOnly ? ["--import", "./tests/e2e/auth-provider.mjs"]
    : ocrOnly || journey ? ["--import", "./tests/e2e/ocr-provider.mjs"] : [];
  const server = spawn(process.execPath, [...preload, "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port], {
    windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...env, STRIPE_WEBHOOK_SECRET: webhookSecret, ...((ocrOnly || journey) && { GEMINI_API_KEY: "test-only" }) },
  });
  let browser;
  try {
    let ready = false;
    server.stdout.on("data", chunk => { if (String(chunk).includes("Ready in")) ready = true; });
    const failuresSeen = new Set();
    let privateMarkerSeen = false;
    // Never forward raw server logs, credentials or user data to the test reporter.
    createInterface({ input: server.stderr }).on("line", line => {
      if (line.includes("private-test-marker")) privateMarkerSeen = true;
      if (!line.startsWith('{"service":"matchwise"')) return;
      try {
        const { event, status } = JSON.parse(line);
        failuresSeen.add(event + "/" + status);
      } catch {
        failuresSeen.add("malformed");
      }
    });
    for (let i = 0; !ready && i < 150 && server.exitCode === null; i++) await delay(200);
    assert.ok(ready, "Cannot start the isolated test server. Run pnpm build before testing.");
    browser = await chromium.launch({ channel: env.E2E_BROWSER || "chrome" });
    await runSuite(browser);
    assert.ok(failuresSeen.has("stripe.signature/400"), "Missing webhook signature warning");
    assert.ok(!failuresSeen.has("quota.read/undefined"), "Unexpected quota read failure");
    if (ocrOnly) assert.ok(failuresSeen.has("gemini.ocr/503"), "Missing simulated OCR failure");
    assert.ok(!failuresSeen.has("malformed") && !privateMarkerSeen, "Unsafe or malformed server log");
    console.log("PASS Production monitoring and private marker check");
  } finally {
    server.kill();
    await browser?.close();
  }
}

await check("Production browser run", main);
if (failures.length) process.exitCode = 1;

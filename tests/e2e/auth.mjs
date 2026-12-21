import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function testAuth({ page, origin, admin }) {
  const email = "matchwise-e2e-" + randomUUID() + "@example.com";
  const password = randomUUID() + "Aa9!";
  const replacement = randomUUID() + "Bb8!";
  const field = name => page.locator('.auth-form [name="' + name + '"]');
  const submit = async path => {
    await page.locator('.auth-form button[type="submit"]').click();
    await page.waitForURL(origin + path);
  };
  const signOut = async () => {
    await page.goto(origin + "/settings");
    await page.locator(".signout-button").click();
    await page.waitForURL(origin + "/login?message=signed-out");
  };
  async function callback(params, destination) {
    // Follow only the expected clean location. Do not log one-time links.
    const response = await page.request.get(origin + "/auth/confirm", { params, maxRedirects: 0 });
    assert.equal(response.status(), 307);
    assert.match(response.headers()["cache-control"], /no-store/);
    assert.equal(response.headers()["referrer-policy"], "no-referrer");
    const target = new URL(response.headers().location, origin);
    assert.ok(target.href === origin + destination, "Unexpected callback destination for " + destination);
    await page.goto(origin + destination);
    await page.waitForURL(origin + destination);
  }

  const request = page.request;
  const get = path => request.get(origin + path, { maxRedirects: 0 });
  for (const [width, colorScheme] of [[360, "dark"], [1440, "light"]]) {
    await page.setViewportSize({ width, height: 810 });
    await page.emulateMedia({ colorScheme });
    for (const path of ["/signup", "/forgot-password", "/login?next=%2Fbilling"]) {
      await page.goto(origin + path);
      const googleLink = page.getByRole("link", { name: "Continue with Google" });
      if (path === "/signup") {
        await page.getByRole("button", { name: "Create account" }).waitFor();
        assert.equal(await googleLink.count(), 0);
      } else {
        await googleLink.waitFor();
        await page.getByText("Private testing only", { exact: true }).waitFor();
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  }
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  assert.equal(await field("password").getAttribute("type"), "text");
  await page.getByRole("button", { name: "Hide password", exact: true }).click();
  assert.equal(await field("password").getAttribute("type"), "password");
  const google = await page.getByRole("link", { name: "Continue with Google" }).getAttribute("href");
  const start = await get(google);
  assert.equal(start.status(), 303);
  const provider = new URL(start.headers().location);
  assert.equal(provider.origin, new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin);
  assert.equal(provider.searchParams.get("provider"), "google");
  assert.equal(provider.searchParams.get("redirect_to"), "http://localhost:3000/auth/confirm");
  assert.ok(provider.searchParams.get("code_challenge"));
  assert.ok(!provider.href.includes("billing"));
  assert.equal((await request.get(origin + google, {
    headers: { "sec-purpose": "prefetch" }, maxRedirects: 0,
  })).status(), 403);
  await callback({ error: "access_denied" }, "/login?error=google&next=%2Fbilling");
  await page.getByRole("alert").filter({ hasText: "Google" }).waitFor();
  for (const [path, target] of [[google, "/billing"], ["/auth/google?next=//example.com", "/dashboard"]]) {
    await get(path);
    const response = await get("/auth/confirm?code=fixture-code");
    assert.equal(response.headers().location, target);
    assert.ok(!(await page.context().cookies()).some(c => c.name === "mw-google-next"), "Google destination still present");
    await page.context().clearCookies();
  }
  console.log("PASS Simulated Google start, cancellation, PKCE callback and local destinations");

  await page.goto(origin + "/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.waitForURL(origin + "/forgot-password");
  await page.getByRole("button", { name: "Send reset link" }).waitFor();
  await field("email").fill(email);
  await submit("/forgot-password?message=sent");
  await page.getByRole("heading", { name: "Check your inbox." }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Continue with Google" }).count(), 0);
  const fallback = await get("/?code=fixture-code&next=//example.com");
  assert.equal(fallback.status(), 307);
  const destination = new URL(fallback.headers().location, origin);
  assert.equal(destination.href, origin + "/auth/confirm?code=fixture-code");
  const recovery = await get(destination.pathname + destination.search);
  assert.equal(recovery.headers().location, "/reset-password");
  await page.context().clearCookies();
  console.log("PASS Simulated email request and Site URL fallback");

  await page.goto(origin + "/reset-password");
  await page.waitForURL(origin + "/forgot-password?error=expired");
  await callback({ error: "access_denied", error_code: "otp_expired", next: "/reset-password" },
    "/forgot-password?error=expired");
  await callback({ code: randomUUID(), next: "/reset-password" }, "/forgot-password?error=browser");
  await page.getByRole("alert").filter({ hasText: "same browser profile" }).waitFor();
  console.log("PASS Missing session, expired link and missing PKCE verifier");

  await page.goto(origin + "/signup");
  await field("email").fill(email);
  await field("password").fill(password);
  await field("confirmPassword").fill(replacement);
  await submit("/signup?error=invalid");

  // Supabase generates one-time links for this fixture without sending mail.
  const signup = await admin.auth.admin.generateLink({ type: "signup", email, password });
  if (signup.error) throw signup.error;
  const { user, properties } = signup.data;
  assert.ok(user.id && user.email === email, "Expected the new synthetic account");
  try {
    await callback({ type: "signup", token_hash: properties.hashed_token }, "/dashboard");
    await page.locator(".usage-card").waitFor();
    await signOut();
    console.log("PASS Sign-up password validation, confirmation and sign-out");

    const recovery = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (recovery.error) throw recovery.error;
    assert.equal(recovery.data.user.id, user.id);
    const link = { type: "recovery", token_hash: recovery.data.properties.hashed_token };
    await callback(link, "/reset-password");
    await field("password").fill(replacement);
    await field("confirmPassword").fill(password);
    await submit("/reset-password?error=mismatch");
    await field("password").fill(replacement);
    await field("confirmPassword").fill(replacement);
    await submit("/dashboard");
    await signOut();
    await callback(link, "/forgot-password?error=expired");
    assert.equal((await page.request.get(origin + "/api/history/export")).status(), 401);
    console.log("PASS Password update, confirmation mismatch and used-link rejection");

    await page.goto(origin + "/login?next=%2Fhistory");
    await field("email").fill(email);
    await field("password").fill(replacement);
    await submit("/history");
    await page.context().clearCookies();
    await page.goto(origin + "/history");
    await page.waitForURL(origin + "/login?next=%2Fhistory");
    assert.equal((await page.request.get(origin + "/api/history/export")).status(), 401);
    console.log("PASS Sign-in with replacement password and loss of browser session");
  } finally {
    const removed = await admin.auth.admin.deleteUser(user.id);
    if (removed.error) throw removed.error;
    console.log("CLEANUP temporary auth account");
  }
}

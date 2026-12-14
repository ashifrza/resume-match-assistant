import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function testAuth({ page, origin, admin }) {
  const email = "matchwise-e2e-" + randomUUID() + "@example.com";
  const password = randomUUID() + "Aa9!";
  const replacement = randomUUID() + "Bb8!";
  const field = name => page.locator('.auth-form [name="' + name + '"]');
  const submit = async path => {
    await page.locator(".auth-form button").click();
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
    await submit("/reset-password?error=invalid");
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

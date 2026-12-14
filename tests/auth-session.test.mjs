import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createServerClient } from "@supabase/ssr";

// Separate in-memory cookie stores represent different browser profiles.
// All provider requests stay in this process.
function server(jar, fetch) {
  return createServerClient("https://fixture.invalid", "test-only", {
    global: { fetch },
    cookieOptions: { name: "test-session" },
    cookies: {
      getAll: () => Array.from(jar, ([name, value]) => ({ name, value })),
      setAll: changes => {
        for (const { name, value } of changes) {
          if (value) jar.set(name, value);
          else jar.delete(name);
        }
      },
    },
  });
}

test("a rejected refresh for an expired session removes the session cookie", async t => {
  // Suppress just the SDK's expected diagnostic for the simulated rejection.
  const logError = console.error;
  t.mock.method(console, "error", (error, ...args) => {
    if (error?.message !== "Session expired") logError(error, ...args);
  });
  const jar = new Map([["test-session", JSON.stringify({
    access_token: "expired-fixture", refresh_token: "expired-fixture", expires_at: 1,
  })]]);
  let refreshes = 0;
  const client = server(jar, async url => {
    assert.equal(new URL(url).searchParams.get("grant_type"), "refresh_token");
    refreshes++;
    return Response.json({ code: "refresh_token_not_found", message: "Session expired" }, { status: 400 });
  });
  const { data } = await client.auth.getClaims();
  assert.ok(!data?.claims);
  assert.equal(refreshes, 1);
  assert.equal(jar.has("test-session"), false);
});

test("PKCE recovery uses the initiating browser profile and preserves the recovery destination", async () => {
  const jar = new Map();
  let challenge;
  const provider = async (url, options) => {
    const body = JSON.parse(options.body);
    if (new URL(url).pathname === "/auth/v1/recover") {
      challenge = body.code_challenge;
      assert.equal(body.code_challenge_method, "s256");
      return Response.json({});
    }
    assert.equal(new URL(url).searchParams.get("grant_type"), "pkce");
    assert.equal(createHash("sha256").update(body.code_verifier).digest("base64url"), challenge);
    return Response.json({
      access_token: "fixture", refresh_token: "fixture", expires_in: 3600, user: { id: "fixture" },
    });
  };
  const sent = await server(jar, provider).auth.resetPasswordForEmail("fixture@example.com");
  assert.ifError(sent.error);
  const other = await server(new Map(), provider).auth.exchangeCodeForSession("test-code");
  assert.equal(other.error?.code, "pkce_code_verifier_not_found");
  const same = await server(jar, provider).auth.exchangeCodeForSession("test-code");
  assert.ifError(same.error);
  assert.equal(same.data.redirectType, "recovery");
  assert.ok(same.data.session);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  hostedLink, razorpayClient, razorpayUpdate, subscriptionEvent, testConfig, validSignature,
} from "../src/lib/billing/razorpay-test.ts";

const env = {
  RAZORPAY_KEY_ID: "rzp_test_fixture", RAZORPAY_KEY_SECRET: "fixture",
  RAZORPAY_PLAN_ID: "plan_demo", RAZORPAY_WEBHOOK_SECRET: "local-webhook-fixture",
  SUPABASE_SECRET_KEY: "fixture",
};
const subscription = {
  entity: "subscription", id: "sub_example", status: "active",
  quantity: 1, notes: { app_user_id: "owner" }, plan_id: env.RAZORPAY_PLAN_ID,
  paid_count: 1, current_end: Math.floor(Date.now() / 1000) + 86400,
};
const update = overrides => razorpayUpdate(
  { ...subscription, ...overrides }, "owner", subscription.id, subscription.plan_id,
);

test("Razorpay rejects incomplete or live configuration", () => {
  assert.ok(testConfig(env));
  for (const key of Object.keys(env)) assert.equal(testConfig({ ...env, [key]: "" }), null);
  assert.equal(testConfig({ ...env, RAZORPAY_WEBHOOK_SECRET: env.RAZORPAY_KEY_SECRET }), null);
  assert.throws(() => razorpayClient({ ...env, RAZORPAY_KEY_ID: "rzp_live_fixture" }));
});

test("Razorpay webhook verifies the original bytes and extracts only subscription events", () => {
  const encode = event => Buffer.from(JSON.stringify({
    entity: "event", event, payload: { subscription: { entity: subscription } },
  }));
  const body = encode("subscription.charged");
  const secret = env.RAZORPAY_WEBHOOK_SECRET;
  const signature = createHmac("sha256", secret).update(body).digest("hex");
  assert.ok(validSignature(body, signature, secret));
  assert.equal(validSignature(Buffer.concat([body, Buffer.from(" ")]), signature, secret), false);
  for (const bad of [null, "abc", "z".repeat(64)]) assert.equal(validSignature(body, bad, secret), false);
  assert.equal(subscriptionEvent(body), subscription.id);
  assert.equal(subscriptionEvent(encode("payment.captured")), null);
});

test("Only the bound account, subscription, plan and quantity can update access", () => {
  for (const changed of [{ notes: {} }, { id: "sub_other" }, { plan_id: "plan_other" },
    { quantity: 2 }, { status: "unknown" }, { entity: "payment" }]) {
    assert.throws(() => update(changed));
  }
});

test("Only active, paid, unexpired subscriptions unlock Pro", () => {
  assert.equal(update({}).plan_key, "pro");
  for (const status of ["created", "authenticated", "pending", "paused", "halted", "expired", "cancelled", "completed"]) {
    assert.equal(update({ status }).plan_key, "free");
  }
  for (const change of [{ paid_count: 0 }, { current_end: null }, { current_end: 1 }]) {
    assert.equal(update(change).plan_key, "free");
  }
});

test("Only hosted Razorpay checkout links are accepted", () => {
  assert.equal(hostedLink("https://rzp.io/i/demo"), "https://rzp.io/i/demo");
  for (const url of [null, "", "/billing", "https://rzp.io", "http://rzp.io/x",
    "https://rzp.io.example.org/x", "https://someone@rzp.io/x"]) assert.equal(hostedLink(url), null);
});

test("Checkout validates INR 499 monthly before creating a subscription and binds cancellation to its ID", async t => {
  const calls = [];
  const price = { id: subscription.plan_id, period: "monthly", interval: 1, item: { currency: "INR", amount: 499 } };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.redirect, "error");
    calls.push([url, options.method, options.body && JSON.parse(options.body)]);
    return Response.json(url.includes("/plans/") ? price : subscription);
  });
  const api = razorpayClient(env);
  await assert.rejects(api.start("owner"), /monthly INR/);
  assert.equal(calls.length, 1);
  price.item.amount = 49900;
  await api.start("owner");
  assert.equal(calls[2][0], "https://api.razorpay.com/v1/subscriptions");
  assert.equal(calls[2][1], "POST");
  assert.deepEqual(calls[2][2].notes, { app_user_id: "owner" });
  assert.equal(calls[2][2].plan_id, price.id);
  await api.fetch(subscription.id);
  await api.cancel(subscription.id);
  assert.deepEqual(calls[4], [calls[3][0] + "/cancel", "POST", { cancel_at_cycle_end: false }]);
  assert.throws(() => api.fetch("../invalid"));
});

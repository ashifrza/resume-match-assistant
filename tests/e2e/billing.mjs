import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import Stripe from "stripe";

async function deliver({ page, origin, webhookSecret }, stripe, subscription, kind, live = false) {
  const type = "customer.subscription." + kind;
  const payload = JSON.stringify({
    id: "evt_local_" + kind, type, livemode: live, data: { object: subscription },
  });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
  const result = await page.request.post(origin + "/api/stripe/webhook", {
    data: payload, headers: { "stripe-signature": signature, "content-type": "application/json" },
  });
  assert.equal(result.status(), 200, "Subscription webhook should succeed");
  return result.json();
}

async function usage(client) {
  const { data, error } = await client.rpc("get_analysis_usage");
  if (error) throw error;
  return data[0];
}

async function binding(client) {
  const { data, error } = await client.from("account_subscriptions").select("*").single();
  if (error) throw error;
  return data;
}

export async function testBilling(suite) {
  const { page, client, origin, appOrigin, user } = suite;
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const price = await stripe.prices.retrieve(process.env.STRIPE_PRICE_ID);
  assert.ok(!price.livemode && price.active && price.recurring, "Active recurring test price required");
  const post = endpoint => page.request.post(origin + "/api/billing/" + endpoint, {
    headers: { origin: appOrigin }, maxRedirects: 0,
  });
  const initial = await usage(client);
  assert.equal(initial.quota_limit, 5);
  await page.goto(origin + "/billing");
  await page.getByRole("button", { name: "Start test checkout" }).waitFor();
  const response = await post("checkout");
  const redirect = new URL(response.headers().location);
  assert.equal(redirect.origin, "https://checkout.stripe.com");
  const id = redirect.pathname.split("/").at(-1);
  assert.ok(id.startsWith("cs_test_"), "Expected a test checkout");
  const session = await stripe.checkout.sessions.retrieve(id, { expand: ["line_items", "customer"] });
  const customer = session.customer;
  assert.ok(customer && customer.livemode === false && customer.metadata.app_user_id === user.id,
    "Only use a customer created for this temporary account");
  try {
    try {
      assert.equal(session.client_reference_id, user.id);
      assert.equal(session.mode, "subscription");
      assert.equal(session.line_items.data[0].price.id, price.id);
      assert.equal(session.success_url, appOrigin + "/billing?checkout=success");
      assert.equal((await binding(client)).provider_customer_id, customer.id);
      assert.equal((await usage(client)).quota_limit, 5);
      const repeat = await post("checkout");
      assert.ok(repeat.headers().location === response.headers().location, "Reuse open Checkout");
      console.log("PASS Checkout binds the test account, reuses the open session and leaves quota at 5");
    } finally {
      await stripe.checkout.sessions.expire(id);
    }

    const card = await stripe.paymentMethods.attach("pm_card_visa", { customer: customer.id });
    const subscription = await stripe.subscriptions.create({
      customer: customer.id, items: [{ price: price.id }], default_payment_method: card.id,
      metadata: { app_user_id: user.id }, payment_behavior: "error_if_incomplete",
    });
    assert.equal(subscription.status, "active");
    const send = (kind, live) => deliver(suite, stripe, subscription, kind, live);
    assert.equal((await send("created", true)).ignored, true);
    assert.equal((await usage(client)).quota_limit, 5);
    assert.ok((await post("checkout")).headers().location.endsWith("subscription-exists"));
    await Promise.all([send("created"), send("created")]);
    const saved = await binding(client);
    await send("created");
    assert.equal((await binding(client)).updated_at, saved.updated_at);
    const upgraded = await usage(client);
    assert.equal(upgraded.quota_limit, 50);
    assert.equal(upgraded.analyses_used, initial.analyses_used);
    await page.goto(origin + "/billing?checkout=success");
    await page.getByText("Pro (test)", { exact: true }).waitFor();
    await page.getByText(initial.analyses_used + " of 50 used", { exact: true }).waitFor();
    assert.ok((await post("checkout")).headers().location.endsWith("subscription-exists"));
    assert.equal(new URL((await post("portal")).headers().location).origin, "https://billing.stripe.com");
    console.log("PASS Concurrent delivery, replay, Pro usage, duplicate checkout prevention and portal");

    await stripe.subscriptions.update(subscription.id, { metadata: { app_user_id: "unlinked" } });
    await send("updated");
    assert.equal((await usage(client)).quota_limit, 5);
    assert.ok((await post("portal")).headers().location.endsWith("subscription-not-found"));
    await stripe.subscriptions.update(subscription.id, {
      metadata: { app_user_id: user.id }, cancel_at_period_end: true,
    });
    await send("updated");
    assert.equal((await binding(client)).cancel_at_period_end, true);
    assert.equal((await usage(client)).quota_limit, 50);
    console.log("PASS Mismatched account loses access, scheduled cancellation retains paid period");

    await stripe.subscriptions.cancel(subscription.id);
    await send("deleted");
    await send("created");
    const ended = await usage(client);
    assert.equal(ended.quota_limit, 5);
    assert.equal(ended.analyses_used, initial.analyses_used);
    await page.goto(origin + "/billing");
    await page.getByText("Free plan", { exact: true }).waitFor();
    console.log("PASS Cancellation and out-of-order delivery restore Free");
  } finally {
    const removed = await stripe.customers.del(customer.id);
    assert.ok(removed.deleted);
    console.log("CLEANUP Stripe test customer");
  }
}

// Test Clocks require a customer created on that clock, separate from Checkout.
export async function testRenewal(suite, admin, { user, client }) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const clocks = stripe.testHelpers.testClocks;
  const clock = await clocks.create({ frozen_time: Math.floor(Date.now() / 1000), name: "Matchwise renewal test" });
  try {
    const customer = await stripe.customers.create({
      test_clock: clock.id, payment_method: "pm_card_visa",
      invoice_settings: { default_payment_method: "pm_card_visa" }, metadata: { app_user_id: user.id },
    });
    const { error } = await admin.from("account_subscriptions").insert({
      user_id: user.id, provider_customer_id: customer.id, plan_key: "free", status: "incomplete",
    });
    if (error) throw error;
    const reservation = await client.rpc("consume_analysis_quota");
    if (reservation.error) throw reservation.error;
    const sub = await stripe.subscriptions.create({
      customer: customer.id, items: [{ price: process.env.STRIPE_PRICE_ID }],
      metadata: { app_user_id: user.id }, payment_behavior: "error_if_incomplete",
    });
    await deliver(suite, stripe, sub, "created");
    const originalEnd = sub.items.data[0].current_period_end;
    await clocks.advance(clock.id, { frozen_time: originalEnd + 7200 });
    for (let i = 0; i < 45; i++) {
      await delay(2000);
      const state = await clocks.retrieve(clock.id);
      if (state.status === "ready") break;
      assert.equal(state.status, "advancing");
    }
    const renewed = await stripe.subscriptions.retrieve(sub.id);
    assert.equal(renewed.status, "active");
    assert.ok(renewed.items.data[0].current_period_end > originalEnd);
    await deliver(suite, stripe, sub, "updated");
    assert.equal(Date.parse((await binding(client)).current_period_ends_at), renewed.items.data[0].current_period_end * 1000);
    const after = await usage(client);
    assert.equal(after.quota_limit, 50);
    assert.equal(after.analyses_used, 1);
    console.log("PASS Sandbox renewal advances the period and preserves monthly usage");
  } finally {
    await clocks.del(clock.id);
    console.log("CLEANUP Stripe renewal clock and test customer");
  }
}

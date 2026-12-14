import assert from "node:assert/strict";
import Stripe from "stripe";

export async function testBilling({ page, client, origin, appOrigin, user, webhookSecret, check }) {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const price = await stripe.prices.retrieve(process.env.STRIPE_PRICE_ID);
  assert.ok(!price.livemode && price.active && price.recurring, "Active recurring test price required");
  const post = endpoint => page.request.post(origin + "/api/billing/" + endpoint, {
    headers: { origin: appOrigin }, maxRedirects: 0,
  });
  const usage = async () => {
    const { data, error } = await client.rpc("get_analysis_usage");
    if (error) throw error;
    return data[0];
  };
  const initial = await usage();
  assert.equal(initial.quota_limit, 5);
  await page.goto(origin + "/billing");
  await page.getByRole("button", { name: "Start test checkout" }).waitFor();
  await check("Stripe Checkout creates a test session with the correct account and price", async () => {
    const response = await post("checkout");
    const redirect = new URL(response.headers().location);
    assert.equal(redirect.origin, "https://checkout.stripe.com");
    const id = redirect.pathname.split("/").at(-1);
    assert.ok(id.startsWith("cs_test_"), "Expected a test checkout");
    const session = await stripe.checkout.sessions.retrieve(id, { expand: ["line_items"] });
    assert.equal(session.client_reference_id, user.id);
    try {
      assert.equal(session.mode, "subscription");
      assert.equal(session.line_items.data[0].price.id, price.id);
      assert.equal(session.success_url, appOrigin + "/billing?checkout=success");
    } finally {
      await stripe.checkout.sessions.expire(id);
    }
  });

  // Exercise provider state and our real webhook handler independently of hosted card entry.
  const customer = await stripe.customers.create({
    description: "Matchwise automated test", payment_method: "pm_card_visa",
    invoice_settings: { default_payment_method: "pm_card_visa" },
  });
  assert.equal(customer.livemode, false);
  try {
    const subscription = await stripe.subscriptions.create({
      customer: customer.id, items: [{ price: price.id }],
      metadata: { app_user_id: user.id }, payment_behavior: "error_if_incomplete",
    });
    assert.equal(subscription.status, "active");
    async function deliver(type) {
      const payload = JSON.stringify({ id: "evt_local_test", type, data: { object: subscription } });
      const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
      const result = await page.request.post(origin + "/api/stripe/webhook", {
        data: payload, headers: { "stripe-signature": signature, "content-type": "application/json" },
      });
      assert.equal(result.status(), 200, "Subscription webhook should succeed");
      assert.deepEqual(await result.json(), { received: true });
    }
    await deliver("customer.subscription.created");
    await deliver("customer.subscription.created");
    const upgraded = await usage();
    assert.equal(upgraded.quota_limit, 50);
    assert.equal(upgraded.analyses_used, initial.analyses_used);
    await page.goto(origin + "/billing?checkout=success");
    await page.getByText("Pro (test)", { exact: true }).waitFor();
    await page.getByText(initial.analyses_used + " of 50 used", { exact: true }).waitFor();
    console.log("PASS Signed webhook, repeat delivery and Pro quota");
    await check("Duplicate checkout prevention and Stripe test portal", async () => {
      const duplicate = await post("checkout");
      assert.ok(duplicate.headers().location.endsWith("subscription-exists"));
      const portal = await post("portal");
      assert.equal(new URL(portal.headers().location).origin, "https://billing.stripe.com");
    });
    await stripe.subscriptions.cancel(subscription.id);
    await deliver("customer.subscription.deleted");
    // A delayed creation event must not restore the canceled plan.
    await deliver("customer.subscription.created");
    const ended = await usage();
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

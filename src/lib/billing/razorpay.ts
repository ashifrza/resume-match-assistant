import "server-only";
import { getBillingAdmin, getStripeClient } from "./stripe";
import { isEnded } from "./subscription";
import { hostedLink, razorpayClient, razorpayUpdate } from "./razorpay-test";

type Client = ReturnType<typeof razorpayClient>;

// Every write compares the row version read BEFORE calling the provider. A
// delayed response must never overwrite a cancellation or a new checkout.
function nextVersion(current: string) {
  return new Date(Math.max(Date.now(), Date.parse(current) + 1)).toISOString();
}

export async function syncRazorpay(id: string, client: Client, owner?: string, cancel = false) {
  const admin = getBillingAdmin();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: row, error } = await admin.from("account_subscriptions")
      .select("user_id, provider_price_id, status, plan_key, current_period_ends_at, updated_at")
      .eq("provider", "razorpay").eq("provider_subscription_id", id).maybeSingle();
    if (error) throw error;
    if (!row || (owner && row.user_id !== owner) || isEnded(row.status)) return null;
    if (row.provider_price_id !== client.plan) throw new Error("Unexpected linked plan");

    // Webhook payloads identify the object only. Re-fetch with test credentials
    // for both signed deliveries and signed-in users checking their payment.
    let sub = await client.fetch(id);
    let changes = razorpayUpdate(sub, row.user_id, id, client.plan);
    if (cancel && !isEnded(changes.status)) {
      sub = await client.cancel(id);
      changes = razorpayUpdate(sub, row.user_id, id, client.plan);
      if (changes.status !== "canceled") throw new Error("Cancellation unconfirmed");
      cancel = false;
    }
    if (changes.status === row.status && changes.plan_key === row.plan_key &&
        (changes.current_period_ends_at === row.current_period_ends_at ||
        (changes.current_period_ends_at && Date.parse(changes.current_period_ends_at) === Date.parse(row.current_period_ends_at)))) {
      return sub;
    }
    const result = await admin.from("account_subscriptions")
      .update({ ...changes, updated_at: nextVersion(row.updated_at) })
      .eq("user_id", row.user_id).eq("provider", "razorpay")
      .eq("provider_subscription_id", id).eq("updated_at", row.updated_at)
      .select("user_id").maybeSingle();
    if (result.error) throw result.error;
    if (result.data) return sub;
  }
  throw new Error("Concurrent subscription update");
}

export async function razorpayAction(userId: string, action: "checkout" | "refresh" | "cancel") {
  const admin = getBillingAdmin();
  const client = razorpayClient(process.env);
  const { data: row, error } = await admin.from("account_subscriptions")
    .select("provider, provider_customer_id, provider_subscription_id, status, updated_at")
    .eq("user_id", userId).maybeSingle();
  if (error) throw error;

  if (row?.provider === "razorpay" && !isEnded(row.status)) {
    const sub = await syncRazorpay(row.provider_subscription_id, client, userId, action === "cancel");
    if (action === "checkout" && sub?.status === "created") {
      const link = hostedLink(sub.short_url);
      if (!link) throw new Error("Missing checkout link");
      return link;
    }
    return "razorpay-synced";
  }
  if (action !== "checkout") return "razorpay-synced";
  if (row?.provider === "stripe") {
    if (row.provider_subscription_id && !isEnded(row.status)) return "subscription-exists";
    if (!row.provider_customer_id) return "database-not-ready";
    // Stripe may have completed checkout before its webhook reached us.
    const stripe = getStripeClient();
    const customer = row.provider_customer_id;
    const sessions = await stripe.checkout.sessions.list({ customer, status: "open", limit: 1 });
    if (sessions.data.length) return "stripe-open";
    for await (const sub of stripe.subscriptions.list({ customer, status: "all" })) {
      if (!isEnded(sub.status)) return "subscription-exists";
    }
  }

  const sub = await client.start(userId);
  const link = hostedLink(sub.short_url);
  if (!link || sub.status !== "created" || !/^sub_[a-zA-Z0-9]+$/.test(sub.id)) {
    throw new Error("Unexpected checkout response");
  }
  const binding = {
    ...razorpayUpdate(sub, userId, sub.id, client.plan),
    user_id: userId, provider: "razorpay", provider_customer_id: null,
    provider_subscription_id: sub.id, provider_price_id: client.plan,
    cancel_at_period_end: false,
    updated_at: row ? nextVersion(row.updated_at) : new Date().toISOString(),
  };
  const table = admin.from("account_subscriptions");
  const saved = row
    ? await table.update(binding).eq("user_id", userId).eq("provider", row.provider)
        .eq("updated_at", row.updated_at).select("user_id").maybeSingle()
    : await table.insert(binding).select("user_id").maybeSingle();
  if (saved.error || !saved.data) {
    // No link was shared and customer notifications are off. Unused links
    // also time out after an hour if the provider cannot cancel a created sub.
    await client.cancel(sub.id).catch(() => undefined);
    if (saved.error && saved.error.code !== "23505") throw saved.error;
    return "razorpay-retry";
  }
  return link;
}

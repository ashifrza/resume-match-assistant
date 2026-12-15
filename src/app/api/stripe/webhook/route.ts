import { recordFailure } from "@/lib/monitoring";
import "server-only";
import type Stripe from "stripe";
import { getBillingAdmin, getStripeClient } from "@/lib/billing/stripe";
import { subscriptionUpdate } from "@/lib/billing/subscription";

export const runtime = "nodejs";

const handledEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const priceId = process.env.STRIPE_PRICE_ID?.trim();
  if (!secret || !priceId?.startsWith("price_") || !process.env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_")) {
    recordFailure("stripe.config", 500);
    return Response.json({ error: "Webhook configuration is incomplete." }, { status: 500 });
  }

  const stripe = getStripeClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature ?? "", secret);
  } catch {
    recordFailure("stripe.signature", 400);
    return Response.json({ error: "Webhook signature is invalid." }, { status: 400 });
  }

  if (!handledEvents.has(event.type) || event.livemode !== false || event.account) {
    return Response.json({ received: true, ignored: true });
  }

  try {
    const snapshot = event.data.object as Stripe.Subscription;
    const customerId = typeof snapshot.customer === "string" ? snapshot.customer : snapshot.customer.id;
    const admin = getBillingAdmin();
    // Read the version before Stripe. If another delivery wins the write, re-read
    // both sources so a slower request cannot restore an outdated entitlement.
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: current, error } = await admin.from("account_subscriptions")
        .select("user_id, provider_customer_id, provider_subscription_id, provider_price_id, plan_key, status, current_period_ends_at, cancel_at_period_end, updated_at")
        .eq("provider_customer_id", customerId)
        .eq("provider", "stripe")
        .maybeSingle();
      if (error) throw error;
      if (!current) return Response.json({ received: true, ignored: true });

      const subscription = await stripe.subscriptions.retrieve(snapshot.id);
      const next = subscriptionUpdate(current, subscription, priceId);
      if (!next) return Response.json({ received: true, ignored: true });
      const unchanged =
        current.provider_subscription_id === next.provider_subscription_id &&
        current.provider_price_id === next.provider_price_id &&
        current.plan_key === next.plan_key && current.status === next.status &&
        current.cancel_at_period_end === next.cancel_at_period_end &&
        (current.current_period_ends_at === next.current_period_ends_at ||
          (next.current_period_ends_at && Date.parse(current.current_period_ends_at) === Date.parse(next.current_period_ends_at)));
      if (unchanged) return Response.json({ received: true });

      const updatedAt = new Date(Math.max(Date.now(), Date.parse(current.updated_at) + 1));
      const result = await admin.from("account_subscriptions")
        .update({ ...next, updated_at: updatedAt.toISOString() })
        .eq("user_id", current.user_id)
        .eq("provider_customer_id", customerId)
        .eq("updated_at", current.updated_at)
        .select("user_id")
        .maybeSingle();
      if (result.error) {
        recordFailure("stripe.sync", 500);
        return Response.json({ error: "Subscription event could not be processed." }, { status: 500 });
      }
      if (result.data) return Response.json({ received: true });
    }
    recordFailure("stripe.sync", 503);
    return Response.json({ error: "Subscription update in progress." }, { status: 503 });
  } catch {
    recordFailure("stripe.webhook", 500);
    return Response.json({ error: "Subscription event could not be processed." }, { status: 500 });
  }
}

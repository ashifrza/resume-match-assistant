import "server-only";
import Stripe from "stripe";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getStripeClient } from "@/lib/billing/stripe";
import { getSupabaseConfig } from "@/lib/supabase/env";

export const runtime = "nodejs";

const handledEvents = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);
const allowedStatuses = new Set([
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  const supabaseSecretKey = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!signature || !webhookSecret || !supabaseSecretKey) {
    return Response.json({ error: "Webhook configuration is incomplete." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const body = await request.text();
    event = getStripeClient().webhooks.constructEvent(body, signature, webhookSecret);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Stripe webhook signature check failed:", error instanceof Error ? error.message : "unknown error");
    }
    return Response.json({ error: "Webhook signature is invalid." }, { status: 400 });
  }

  if (!handledEvents.has(event.type)) {
    return Response.json({ received: true });
  }

  try {
    const eventSubscription = event.data.object as Stripe.Subscription;
    const stripe = getStripeClient();
    // Read current provider state so an older, delayed event cannot overwrite a newer status.
    const subscription = await stripe.subscriptions.retrieve(eventSubscription.id);
    const userId = subscription.metadata.app_user_id;
    if (!userId || !uuidPattern.test(userId)) {
      return Response.json({ received: true, ignored: true });
    }
    if (!allowedStatuses.has(subscription.status)) {
      return Response.json({ error: "Subscription status is not supported." }, { status: 400 });
    }

    const { url } = getSupabaseConfig();
    const admin = createSupabaseClient(url, supabaseSecretKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const customerId = typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;
    const firstItem = subscription.items.data[0];

    const { error } = await admin.from("account_subscriptions").upsert({
      user_id: userId,
      provider: "stripe",
      provider_customer_id: customerId,
      provider_subscription_id: subscription.id,
      provider_price_id: firstItem?.price.id ?? null,
      plan_key: "pro",
      status: subscription.status,
      current_period_ends_at: firstItem?.current_period_end
        ? new Date(firstItem.current_period_end * 1000).toISOString()
        : null,
      cancel_at_period_end: subscription.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });

    if (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("Could not save Stripe subscription state:", error.message, error.code);
      }
      return Response.json({ error: "Subscription state could not be saved." }, { status: 500 });
    }

    return Response.json({ received: true });
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Stripe subscription webhook failed:", error instanceof Error ? error.message : "unknown error");
    }
    return Response.json({ error: "Subscription event could not be processed." }, { status: 500 });
  }
}

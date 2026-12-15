import { recordFailure } from "@/lib/monitoring";
import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { getBillingAdmin, getStripeClient, isStripeTestCheckoutConfigured } from "@/lib/billing/stripe";
import { isEnded } from "@/lib/billing/subscription";

function billingRedirect(state: string) {
  return NextResponse.redirect(new URL(`/billing?checkout=${state}`, getAppUrl()), 303);
}

export async function POST(request: Request) {
  const expectedOrigin = new URL(getAppUrl()).origin;
  if (request.headers.get("origin") !== expectedOrigin) {
    return NextResponse.json({ error: "This checkout request was not accepted." }, { status: 403 });
  }

  const priceId = process.env.STRIPE_PRICE_ID?.trim();
  if (!priceId || !isStripeTestCheckoutConfigured()) {
    recordFailure("stripe.config");
    return billingRedirect("setup-needed");
  }

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (claimsError || typeof claims?.sub !== "string") {
    return billingRedirect("sign-in-required");
  }
  const userId = claims.sub;

  const { data: existing, error: subscriptionError } = await supabase
    .from("account_subscriptions")
    .select("provider, provider_customer_id, provider_subscription_id, status, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (subscriptionError) {
    recordFailure("billing.read");
    return billingRedirect("database-not-ready");
  }

  if (existing?.provider_subscription_id && !isEnded(existing.status)) {
    return billingRedirect("subscription-exists");
  }

  try {
    const stripe = getStripeClient();
    const switching = existing?.provider === "razorpay";
    let customerId = switching ? null : existing?.provider_customer_id;
    if (!customerId) {
      if (existing && !switching) return billingRedirect("database-not-ready");
      const customer = await stripe.customers.create({
        email: typeof claims.email === "string" ? claims.email : undefined,
        metadata: { app_user_id: userId },
      }, { idempotencyKey: `matchwise-customer-${userId}` });
      // Bind the authenticated user before redirecting. Never overwrite a
      // competing checkout's customer or grant access from a return URL.
      const binding = {
        user_id: userId,
        provider: "stripe",
        provider_customer_id: customer.id,
        provider_subscription_id: null,
        provider_price_id: null,
        current_period_ends_at: null,
        cancel_at_period_end: false,
        plan_key: "free",
        status: "incomplete",
        updated_at: new Date().toISOString(),
      };
      const table = getBillingAdmin().from("account_subscriptions");
      const { error } = switching
        ? await table.update(binding).eq("user_id", userId).eq("provider", "razorpay")
            .eq("updated_at", existing.updated_at).in("status", ["canceled", "incomplete_expired"])
            .select("user_id").single()
        : await table.insert(binding);
      if (error) {
        if (error.code !== "23505") recordFailure("billing.bind");
        return billingRedirect(error.code === "23505" ? "checkout-unavailable" : "database-not-ready");
      }
      customerId = customer.id;
    }
    // A concurrent switch can only win before we publish a Stripe session.
    // After this write a competing checkout will see the open session at Stripe.
    async function redirectToCheckout(url: string) {
      if (process.env.RAZORPAY_KEY_ID?.trim().startsWith("rzp_test_")) {
        const { data, error } = await getBillingAdmin().from("account_subscriptions")
          .update({ updated_at: new Date().toISOString() })
          .eq("user_id", userId).eq("provider", "stripe").eq("provider_customer_id", customerId)
          .select("user_id").maybeSingle();
        if (error || !data) return billingRedirect("subscription-exists");
      }
      return NextResponse.redirect(url, 303);
    }
    // Cover the gap between Checkout completing and webhook delivery.
    for await (const sub of stripe.subscriptions.list({ customer: customerId, status: "all" })) {
      if (!isEnded(sub.status)) return billingRedirect("subscription-exists");
    }
    const [previous] = (await stripe.checkout.sessions.list({ customer: customerId, limit: 1 })).data;
    if (previous?.status === "open") {
      if (previous.client_reference_id !== userId || previous.mode !== "subscription" ||
          previous.metadata?.price_id !== priceId || !previous.url?.startsWith("https://checkout.stripe.com/")) {
        return billingRedirect("checkout-unavailable");
      }
      return await redirectToCheckout(previous.url);
    }
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: userId,
      metadata: { app_user_id: userId, price_id: priceId },
      subscription_data: { metadata: { app_user_id: userId } },
      customer: customerId,
      success_url: `${getAppUrl()}/billing?checkout=success`,
      cancel_url: `${getAppUrl()}/billing?checkout=cancelled`,
    }, {
      idempotencyKey: `checkout-${customerId}-${priceId}-${previous?.id ?? "new"}`,
    });

    if (!session.url || !session.url.startsWith("https://checkout.stripe.com/")) {
      recordFailure("stripe.checkout");
      return billingRedirect("checkout-unavailable");
    }

    return await redirectToCheckout(session.url);
  } catch {
    recordFailure("stripe.checkout");
    return billingRedirect("checkout-unavailable");
  }
}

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
    .select("provider_customer_id, provider_subscription_id, status")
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
    let customerId = existing?.provider_customer_id;
    if (!customerId) {
      if (existing) return billingRedirect("database-not-ready");
      const customer = await stripe.customers.create({
        email: typeof claims.email === "string" ? claims.email : undefined,
        metadata: { app_user_id: userId },
      }, { idempotencyKey: `matchwise-customer-${userId}` });
      // Bind the authenticated user before redirecting. Never overwrite a
      // competing checkout's customer or grant access from a return URL.
      const { error } = await getBillingAdmin().from("account_subscriptions").insert({
        user_id: userId,
        provider_customer_id: customer.id,
        plan_key: "free",
        status: "incomplete",
      });
      if (error) {
        if (error.code !== "23505") recordFailure("billing.bind");
        return billingRedirect(error.code === "23505" ? "checkout-unavailable" : "database-not-ready");
      }
      customerId = customer.id;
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
      return NextResponse.redirect(previous.url, 303);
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

    return NextResponse.redirect(session.url, 303);
  } catch {
    recordFailure("stripe.checkout");
    return billingRedirect("checkout-unavailable");
  }
}

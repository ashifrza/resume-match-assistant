import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { getStripeClient } from "@/lib/billing/stripe";

function billingRedirect(state: string) {
  return NextResponse.redirect(new URL(`/billing?checkout=${state}`, getAppUrl()), 303);
}

export async function POST(request: Request) {
  const expectedOrigin = new URL(getAppUrl()).origin;
  if (request.headers.get("origin") !== expectedOrigin) {
    return NextResponse.json({ error: "This checkout request was not accepted." }, { status: 403 });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const priceId = process.env.STRIPE_PRICE_ID?.trim();
  if (!secretKey?.startsWith("sk_test_") || !priceId?.startsWith("price_")) {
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
    return billingRedirect("database-not-ready");
  }

  const existingStatuses = new Set(["active", "trialing", "incomplete", "past_due", "unpaid", "paused"]);
  if (existing?.provider_subscription_id && existingStatuses.has(existing.status)) {
    return billingRedirect("subscription-exists");
  }

  try {
    const stripe = getStripeClient();
    const email = typeof claims.email === "string" ? claims.email : undefined;
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: userId,
      metadata: { app_user_id: userId },
      subscription_data: { metadata: { app_user_id: userId } },
      ...(existing?.provider_customer_id
        ? { customer: existing.provider_customer_id }
        : email
          ? { customer_email: email }
          : {}),
      success_url: `${getAppUrl()}/billing?checkout=success`,
      cancel_url: `${getAppUrl()}/billing?checkout=cancelled`,
    });

    if (!session.url || !session.url.startsWith("https://checkout.stripe.com/")) {
      return billingRedirect("checkout-unavailable");
    }

    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Stripe test checkout could not be created:", error instanceof Error ? error.message : "unknown error");
    }
    return billingRedirect("checkout-unavailable");
  }
}

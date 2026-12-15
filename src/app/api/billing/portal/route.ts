import { recordFailure } from "@/lib/monitoring";
import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { getStripeClient } from "@/lib/billing/stripe";

function billingRedirect(state: string) {
  return NextResponse.redirect(new URL(`/billing?portal=${state}`, getAppUrl()), 303);
}

export async function POST(request: Request) {
  const expectedOrigin = new URL(getAppUrl()).origin;
  if (request.headers.get("origin") !== expectedOrigin) {
    return NextResponse.json({ error: "This billing request was not accepted." }, { status: 403 });
  }

  if (!process.env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_")) {
    recordFailure("stripe.config");
    return billingRedirect("setup-needed");
  }

  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || typeof userId !== "string") {
    return billingRedirect("sign-in-required");
  }

  const { data: subscription, error } = await supabase
    .from("account_subscriptions")
    .select("provider_customer_id, provider_subscription_id")
    .eq("user_id", userId)
    .eq("provider", "stripe")
    .maybeSingle();

  if (error || !subscription?.provider_customer_id || !subscription.provider_subscription_id) {
    if (error) recordFailure("billing.read");
    return billingRedirect("subscription-not-found");
  }

  try {
    const stripe = getStripeClient();
    const current = await stripe.subscriptions.retrieve(subscription.provider_subscription_id);
    const customer = typeof current.customer === "string" ? current.customer : current.customer.id;
    if (current.livemode !== false || current.metadata.app_user_id !== userId ||
        customer !== subscription.provider_customer_id) {
      recordFailure("stripe.portal");
      return billingRedirect("subscription-not-found");
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: subscription.provider_customer_id,
      return_url: `${getAppUrl()}/billing?portal=returned`,
    });

    if (!session.url || !session.url.startsWith("https://billing.stripe.com/")) {
      recordFailure("stripe.portal");
      return billingRedirect("unavailable");
    }

    return NextResponse.redirect(session.url, 303);
  } catch {
    recordFailure("stripe.portal");
    return billingRedirect("unavailable");
  }
}

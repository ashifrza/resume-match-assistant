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
    .select("provider_customer_id, provider_subscription_id, plan_key")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || subscription?.plan_key !== "pro" || !subscription.provider_customer_id || !subscription.provider_subscription_id) {
    return billingRedirect("subscription-not-found");
  }

  try {
    const session = await getStripeClient().billingPortal.sessions.create({
      customer: subscription.provider_customer_id,
      return_url: `${getAppUrl()}/billing?portal=returned`,
    });

    if (!session.url || !session.url.startsWith("https://billing.stripe.com/")) {
      return billingRedirect("unavailable");
    }

    return NextResponse.redirect(session.url, 303);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Stripe test billing portal could not be created:", error instanceof Error ? error.message : "unknown error");
    }
    return billingRedirect("unavailable");
  }
}

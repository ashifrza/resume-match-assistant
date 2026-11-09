import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { requireUser } from "@/lib/auth/require-user";
import { isStripeTestCheckoutConfigured } from "@/lib/billing/stripe";
import { createClient } from "@/lib/supabase/server";
import { formatQuotaReset, getAnalysisUsage } from "@/lib/usage/analysis-quota";

type SubscriptionRecord = {
  plan_key: string;
  status: string;
  current_period_ends_at: string | null;
  cancel_at_period_end: boolean;
};

const activeStatuses = new Set(["active", "trialing"]);
type BillingSearchParams = Promise<{ checkout?: string | string[] }>;

export default async function BillingPage({ searchParams }: { searchParams: BillingSearchParams }) {
  const user = await requireUser("/billing");
  const params = await searchParams;
  const supabase = await createClient();
  const [usage, subscriptionResult] = await Promise.all([
    getAnalysisUsage(),
    supabase
      .from("account_subscriptions")
      .select("plan_key, status, current_period_ends_at, cancel_at_period_end")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const subscription = subscriptionResult.data as SubscriptionRecord | null;
  const hasActiveSubscription = Boolean(subscription && activeStatuses.has(subscription.status));
  const usagePercent = usage.available ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
  const migrationMissing = ["42P01", "PGRST205"].includes(subscriptionResult.error?.code ?? "");
  const checkoutConfigured = isStripeTestCheckoutConfigured();
  const checkoutState = typeof params.checkout === "string" ? params.checkout : "";
  const checkoutMessages: Record<string, string> = {
    success: "Stripe returned you from test checkout. The signed webhook updates your plan; refresh in a moment if the status still looks unchanged.",
    cancelled: "Test checkout was cancelled. No payment was made.",
    "setup-needed": "Test checkout is not configured yet. Add the Stripe test values and webhook secret described below, then restart the dev server.",
    "sign-in-required": "Your session expired. Sign in again before starting checkout.",
    "database-not-ready": "The subscription table could not be read. Run the subscription foundation migration in Supabase first.",
    "subscription-exists": "A subscription is already associated with this account. This demo does not create duplicate subscriptions.",
    "checkout-unavailable": "Stripe could not start checkout. Confirm the test Price ID and test keys, then try again.",
  };

  if (subscriptionResult.error && !migrationMissing && process.env.NODE_ENV !== "production") {
    console.error("Could not load subscription status:", subscriptionResult.error.message, subscriptionResult.error.code);
  }

  return (
    <AppShell active="billing" userEmail={user.email}>
      <header className="page-heading billing-heading">
        <div>
          <div className="breadcrumb">Workspace / Plan &amp; billing</div>
          <h1>Your plan and usage</h1>
          <p>See your current AI allowance and the billing features planned for this app.</p>
        </div>
        <Link className="button button-outline" href="/analyze"><Icon name="plus" size={15} /> New analysis</Link>
      </header>

      <section className="billing-current" aria-labelledby="billing-current-title">
        <div className="billing-current-top">
          <div>
            <span className="billing-eyebrow"><Icon name="card" size={15} />CURRENT PLAN</span>
            <h2 id="billing-current-title">{hasActiveSubscription ? subscription?.plan_key : "Free plan"}</h2>
            <p>{hasActiveSubscription
              ? `A ${subscription?.status} subscription record is present. The active app limit is still ${usage.limit} requests per month until paid plan entitlements are built.`
              : "Five AI analyses per UTC month. No payment method is needed, and this screen cannot charge you."}</p>
          </div>
          <span className={`billing-status ${hasActiveSubscription ? "connected" : "free"}`}>
            {hasActiveSubscription ? subscription?.status : "No paid plan"}
          </span>
        </div>

        <div className="billing-usage">
          <div className="billing-usage-heading"><strong>Monthly Gemini requests</strong><span>{usage.available ? `${usage.used} of ${usage.limit} used` : "Usage unavailable"}</span></div>
          <div className="quota-track"><span style={{ width: `${usagePercent}%` }} /></div>
          <p>{usage.available ? formatQuotaReset(usage.resetsAt) : "Run the monthly usage-limit migration in Supabase to enable usage tracking."}</p>
        </div>
      </section>

      {migrationMissing && <p className="billing-setup-note" role="status">The subscription table is not set up yet. Run <code>supabase/migrations/20261029000000_add_subscription_foundation.sql</code> in the Supabase SQL Editor. Your current five-request limit continues to work.</p>}
      {subscriptionResult.error && !migrationMissing && <p className="billing-setup-note" role="status">We could not read subscription status. Your current analysis limit is still shown above.</p>}
      {checkoutMessages[checkoutState] && <p className="billing-setup-note billing-checkout-message" role="status">{checkoutMessages[checkoutState]}</p>}

      <div className="billing-grid">
        <section className="panel billing-plan-card billing-plan-active">
          <div className="billing-card-top"><span className="billing-plan-icon"><Icon name="check" size={16} /></span><span className="billing-label">AVAILABLE NOW</span></div>
          <h2>Free</h2>
          <p className="billing-plan-description">The current learning plan for every account.</p>
          <ul>
            <li><Icon name="check" size={14} />Five Gemini analyses each UTC month</li>
            <li><Icon name="check" size={14} />Resume upload and saved reports</li>
            <li><Icon name="check" size={14} />Private account history</li>
          </ul>
          <span className="billing-current-label">Your current plan</span>
        </section>

        <section className="panel billing-plan-card billing-plan-future">
          <div className="billing-card-top"><span className="billing-plan-icon future"><Icon name="sparkles" size={16} /></span><span className="billing-label">NEXT MILESTONE</span></div>
          <h2>Pro test plan</h2>
          <p className="billing-plan-description">Practice a recurring subscription with Stripe test mode. This does not activate paid features or change the five-request AI limit.</p>
          <ul>
            <li><Icon name="check" size={14} />Stripe-hosted test checkout</li>
            <li><Icon name="check" size={14} />Subscription status saved from signed webhooks</li>
            <li><Icon name="clock" size={14} />Plan-based AI request limits come later</li>
          </ul>
          {checkoutConfigured && !hasActiveSubscription ? (
            <form action="/api/billing/checkout" method="post" className="billing-checkout-form">
              <button className="button button-dark" type="submit">Start test checkout <Icon name="arrow-right" size={15} /></button>
              <span>Test mode only. No real charge.</span>
            </form>
          ) : hasActiveSubscription ? (
            <span className="billing-current-label">A Pro test subscription is active</span>
          ) : (
            <button className="button button-outline billing-disabled-button" type="button" disabled>Finish test setup to enable</button>
          )}
        </section>
      </div>

      {!checkoutConfigured && <details className="billing-setup-details">
        <summary>Set up Stripe test mode</summary>
        <ol>
          <li>Create a recurring test price in the Stripe Dashboard while test mode is on. Copy its <code>price_...</code> ID; the amount is only for testing.</li>
          <li>Add <code>STRIPE_SECRET_KEY</code> (starts with <code>sk_test_</code>) and <code>STRIPE_PRICE_ID</code> to your ignored <code>.env.local</code> file.</li>
          <li>In a second VS Code terminal, run <code>stripe listen --forward-to http://localhost:3000/api/stripe/webhook --events "customer.subscription.created,customer.subscription.updated,customer.subscription.deleted"</code>. Copy the printed <code>whsec_...</code> value to <code>STRIPE_WEBHOOK_SECRET</code>.</li>
          <li>Add your Supabase server-only secret key as <code>SUPABASE_SECRET_KEY</code> (starts with <code>sb_secret_</code>). Never add <code>NEXT_PUBLIC_</code> to this variable.</li>
          <li>Restart <code>npm run dev</code> after saving <code>.env.local</code>. The test button appears when all four values are present.</li>
        </ol>
        <p>Keep every secret in <code>.env.local</code>. Do not paste them into chat or commit them to Git.</p>
      </details>}

      <aside className="billing-safety-note"><Icon name="shield" size={16} /><p><strong>Test mode only.</strong> Checkout is created only with a Stripe <code>sk_test_</code> key. Stripe’s signed webhook, not the return page, updates subscription status. The AI allowance stays at five requests a month until plan-based limits are built.</p></aside>
    </AppShell>
  );
}

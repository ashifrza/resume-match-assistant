import { recordFailure } from "@/lib/monitoring";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { requireUser } from "@/lib/auth/require-user";
import { isStripeTestCheckoutConfigured } from "@/lib/billing/stripe";
import { testConfig } from "@/lib/billing/razorpay-test";
import { isEnded } from "@/lib/billing/subscription";
import { createClient } from "@/lib/supabase/server";
import {
  formatQuotaReset,
  getAnalysisUsage,
  PRO_MONTHLY_ANALYSIS_LIMIT,
} from "@/lib/usage/analysis-quota";

type SubscriptionRecord = {
  provider: "stripe" | "razorpay";
  plan_key: string;
  status: string;
  current_period_ends_at: string | null;
  cancel_at_period_end: boolean;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
};

const activeStatuses = new Set(["active", "trialing"]);

function isSubscriptionPeriodValid(periodEnd: string | null | undefined) {
  if (!periodEnd) return true;
  return new Date(periodEnd).getTime() > Date.now();
}

type BillingSearchParams = Promise<{
  checkout?: string | string[];
  portal?: string | string[];
}>;

export const metadata = { title: "Plan and billing" };

export default async function BillingPage({
  searchParams,
}: {
  searchParams: BillingSearchParams;
}) {
  const [user, params, usage, subscriptionResult] = await Promise.all([
    requireUser("/billing"),
    searchParams,
    getAnalysisUsage(),
    (async () => {
      const supabase = await createClient();
      return supabase
        .from("account_subscriptions")
        .select(
          "provider, plan_key, status, current_period_ends_at, cancel_at_period_end, provider_customer_id, provider_subscription_id",
        )
        .maybeSingle();
    })(),
  ]);

  const subscription = subscriptionResult.data as SubscriptionRecord | null;
  const subscriptionPeriodValid = isSubscriptionPeriodValid(
    subscription?.current_period_ends_at,
  );
  const hasActiveSubscription = Boolean(
    subscription &&
    subscription.plan_key === "pro" &&
    activeStatuses.has(subscription.status) &&
    subscriptionPeriodValid,
  );
  const usagePercent = usage.available
    ? Math.min(100, (usage.used / usage.limit) * 100)
    : 0;
  const migrationMissing = ["42P01", "PGRST205"].includes(
    subscriptionResult.error?.code ?? "",
  );
  const checkoutConfigured = isStripeTestCheckoutConfigured();
  const razorpayConfigured = Boolean(testConfig(process.env));
  const provider = subscription?.provider === "razorpay" ? "Razorpay" : "Stripe";
  const razorpayLinked = subscription?.provider === "razorpay" && !isEnded(subscription.status);
  const canManageSubscription = Boolean(
    subscription?.provider === "stripe" &&
    process.env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_") &&
    subscription?.provider_customer_id &&
    subscription.provider_subscription_id && !isEnded(subscription.status),
  );
  const checkoutState =
    typeof params.checkout === "string" ? params.checkout : "";
  const portalState = typeof params.portal === "string" ? params.portal : "";
  const checkoutMessages: Record<string, string> = {
    "stripe-open": "Your Stripe checkout is still open. Finish it or wait for it to expire before switching to Razorpay.",
    "razorpay-unavailable": "Razorpay could not complete this request. Check your plan before trying again.",
    "razorpay-retry": "Your checkout changed in another tab. Check the current plan and try again.",
    "razorpay-limited": "Please wait a minute before checking Razorpay again.",
    "razorpay-synced": "We checked your Razorpay test subscription. Your current plan is shown above.",
    success:
      "Stripe returned you from test checkout. The signed webhook updates your subscription and monthly quota; refresh in a moment if the status still looks unchanged.",
    cancelled: "Test checkout was cancelled. No payment was made.",
    "setup-needed":
      "Test checkout is not configured yet. Add the Stripe test values and webhook secret described below, then restart the dev server.",
    "sign-in-required":
      "Your session expired. Sign in again before starting checkout.",
    "database-not-ready":
      "The subscription table could not be read. Run the subscription foundation migration in Supabase first.",
    "subscription-exists":
      "A subscription is already associated with this account. This demo does not create duplicate subscriptions.",
    "checkout-unavailable":
      "Stripe could not start checkout. Confirm the test Price ID and test keys, then try again.",
  };
  const portalMessages: Record<string, string> = {
    returned:
      "You returned from the Stripe billing portal. Subscription changes may take a moment to appear while the webhook syncs.",
    "setup-needed":
      "Stripe test mode is not configured. Add the test secret key to .env.local and restart the dev server.",
    "sign-in-required":
      "Your session expired. Sign in again before managing the subscription.",
    "subscription-not-found":
      "No Stripe customer subscription is linked to this account yet.",
    unavailable:
      "Stripe could not open the billing portal. Enable the customer portal in Stripe test mode, then try again.",
  };

  if (subscriptionResult.error) recordFailure("billing.read");

  return (
    <AppShell active="billing" userEmail={user.email} usage={usage}>
      <header className="page-heading billing-heading">
        <div>
          <div className="breadcrumb">Workspace / Plan &amp; billing</div>
          <h1>Your plan and usage</h1>
          <p>Check your monthly allowance and manage your test subscription. <Link href="/help#refunds">Cancellations and refunds</Link></p>
        </div>
        <Link className="button button-outline" href="/analyze">
          <Icon name="plus" size={15} /> New analysis
        </Link>
      </header>

      <section
        className="billing-current"
        aria-labelledby="billing-current-title"
      >
        <div className="billing-current-top">
          <div>
            <span className="billing-eyebrow">
              <Icon name="card" size={15} />
              CURRENT PLAN
            </span>
            <h2 id="billing-current-title">
              {hasActiveSubscription ? "Pro (test)" : "Free plan"}
            </h2>
            <p>
              {hasActiveSubscription
                ? usage.limit === PRO_MONTHLY_ANALYSIS_LIMIT
                  ? `Your ${provider} test subscription is ${subscription?.status}. You can run ${usage.limit} Gemini analyses per UTC month.`
                  : `Your ${provider} test subscription is ${subscription?.status}. The current limit is ${usage.limit} per UTC month until the plan-aware quota migration is run.`
                : "Five AI analyses per UTC month. No payment method is needed for the Free plan."}
            </p>
          </div>
          <span
            className={`billing-status ${hasActiveSubscription ? "connected" : "free"}`}
          >
            {hasActiveSubscription ? subscription?.status : "No paid plan"}
          </span>
        </div>

        <div className="billing-usage">
          <div className="billing-usage-heading">
            <strong>Monthly Gemini requests</strong>
            <span>
              {usage.available
                ? `${usage.used} of ${usage.limit} used`
                : "Usage unavailable"}
            </span>
          </div>
          <div className="quota-track">
            <span style={{ width: `${usagePercent}%` }} />
          </div>
          <p>
            {usage.available
              ? formatQuotaReset(usage.resetsAt)
              : "Run the monthly usage-limit migration in Supabase to enable usage tracking."}
          </p>
        </div>
      </section>

      {migrationMissing && (
        <p className="billing-setup-note" role="status">
          The subscription table is not set up yet. Run{" "}
          <code>
            supabase/migrations/20261029000000_add_subscription_foundation.sql
          </code>{" "}
          in the Supabase SQL Editor. Your current five-request limit continues
          to work.
        </p>
      )}
      {subscriptionResult.error && !migrationMissing && (
        <p className="billing-setup-note" role="status">
          We could not read subscription status. Your current analysis limit is
          still shown above.
        </p>
      )}
      {(!usage.available ||
        (hasActiveSubscription &&
          usage.limit !== PRO_MONTHLY_ANALYSIS_LIMIT)) && (
        <p className="billing-setup-note" role="status">
          Plan-based monthly limits are not enabled yet. Run{" "}
          <code>
            supabase/migrations/20261204000000_add_plan_aware_analysis_quota.sql
          </code>{" "}
          in the Supabase SQL Editor, then refresh this page. Until then, the
          limit shown above is enforced.
        </p>
      )}
      {Object.hasOwn(checkoutMessages, checkoutState) && (
        <p
          className="billing-setup-note billing-checkout-message"
          role="status"
        >
          {checkoutMessages[checkoutState]}
        </p>
      )}
      {Object.hasOwn(portalMessages, portalState) && (
        <p
          className="billing-setup-note billing-checkout-message"
          role="status"
        >
          {portalMessages[portalState]}
        </p>
      )}

      <div className="billing-grid">
        <section className="panel billing-plan-card billing-plan-active">
          <div className="billing-card-top">
            <span className="billing-plan-icon">
              <Icon name="check" size={16} />
            </span>
            <span className="billing-label">AVAILABLE NOW</span>
          </div>
          <h2>Free</h2>
          <p className="billing-plan-description">
            Included with every account.
          </p>
          <ul>
            <li>
              <Icon name="check" size={14} />
              Five Gemini analyses each UTC month
            </li>
            <li>
              <Icon name="check" size={14} />
              Resume upload and saved reports
            </li>
            <li>
              <Icon name="check" size={14} />
              Private account history
            </li>
          </ul>
          {!hasActiveSubscription && (
            <span className="billing-current-label">Your current plan</span>
          )}
        </section>

        <section className="panel billing-plan-card billing-plan-future">
          <div className="billing-card-top">
            <span className="billing-plan-icon future">
              <Icon name="sparkles" size={16} />
            </span>
            <span className="billing-label">
              {hasActiveSubscription ? "CURRENT PLAN" : "TEST PLAN"}
            </span>
          </div>
          <h2>Pro test plan</h2>
          <p className="billing-plan-description">
            Try Pro with a simulated monthly payment. No real money changes hands.
          </p>
          <ul>
            <li>
              <Icon name="check" size={14} />
              Hosted checkout with test payment details
            </li>
            <li>
              <Icon name="check" size={14} />
              Subscription status saved from signed webhooks
            </li>
            <li>
              <Icon name="check" size={14} />
              50 Gemini analyses each UTC month
            </li>
          </ul>
          {razorpayLinked ? (
            <div className="billing-checkout-form">
              <strong>Razorpay · {subscription.status.replaceAll("_", " ")}</strong>
              {razorpayConfigured ? (
                <>
                  {subscription.status === "incomplete" && (
                    <form action="/api/billing/razorpay?action=checkout" method="post">
                      <button className="button button-dark" type="submit">Resume test checkout</button>
                    </form>
                  )}
                  <form action="/api/billing/razorpay?action=refresh" method="post">
                    <button className="button button-outline" type="submit">Check payment status</button>
                  </form>
                  <details className="billing-cancel">
                    <summary>Cancel Razorpay test subscription</summary>
                    <p>This ends the test subscription immediately. Your usage count stays the same.</p>
                    <form action="/api/billing/razorpay?action=cancel" method="post">
                      <button className="button button-outline" type="submit">Confirm cancellation</button>
                    </form>
                  </details>
                </>
              ) : <span>Razorpay test mode needs to be configured to manage this subscription.</span>}
            </div>
          ) : hasActiveSubscription || canManageSubscription ? (
            <div className="billing-checkout-form">
              {canManageSubscription ? (
                <form action="/api/billing/portal" method="post">
                  <button className="button button-dark" type="submit">
                    Manage subscription <Icon name="arrow-right" size={15} />
                  </button>
                </form>
              ) : (
                <span className="billing-current-label">
                  A Pro test subscription is active
                </span>
              )}
              {canManageSubscription && <span>Opens Stripe’s test-mode billing portal.</span>}
            </div>
          ) : (checkoutConfigured || razorpayConfigured) && !subscriptionResult.error ? (
            <div className="billing-checkout-form">
              {checkoutConfigured && (
                <form action="/api/billing/checkout" method="post">
                  <button className="button button-dark" type="submit">
                    {razorpayConfigured ? "Start test checkout with Stripe" : "Start test checkout"}
                    <Icon name="arrow-right" size={15} />
                  </button>
                </form>
              )}
              {razorpayConfigured && (
                <>
                  <form action="/api/billing/razorpay?action=checkout" method="post">
                    <button className="button button-outline" type="submit">
                      Test with Razorpay <Icon name="arrow-right" size={15} />
                    </button>
                  </form>
                  <span>Razorpay simulates ₹499/month for 12 months. Return here after checkout to check your plan.</span>
                </>
              )}
            </div>
          ) : (
            <button
              className="button button-outline billing-disabled-button"
              type="button"
              disabled
            >
              Finish test setup to enable
            </button>
          )}
        </section>
      </div>

      {!checkoutConfigured && !razorpayConfigured && process.env.NODE_ENV === "development" && (
        <details className="billing-setup-details">
          <summary>Set up Stripe test mode</summary>
          <ol>
            <li>
              Create a recurring test price in the Stripe Dashboard while test
              mode is on. Copy its <code>price_...</code> ID; the amount is only
              for testing.
            </li>
            <li>
              Add <code>STRIPE_SECRET_KEY</code> (starts with{" "}
              <code>sk_test_</code>) and <code>STRIPE_PRICE_ID</code> to your
              ignored <code>.env.local</code> file.
            </li>
            <li>
              In a second VS Code terminal, run{" "}
              <code>
                stripe listen --forward-to
                http://localhost:3000/api/stripe/webhook --events
                &quot;customer.subscription.created,customer.subscription.updated,customer.subscription.deleted&quot;
              </code>
              . Copy the printed <code>whsec_...</code> value to{" "}
              <code>STRIPE_WEBHOOK_SECRET</code>.
            </li>
            <li>
              Add your Supabase server-only secret key as{" "}
              <code>SUPABASE_SECRET_KEY</code> (starts with{" "}
              <code>sb_secret_</code>). Never add <code>NEXT_PUBLIC_</code> to
              this variable.
            </li>
            <li>
              Restart <code>npm run dev</code> after saving{" "}
              <code>.env.local</code>. The test button appears when all four
              values are present.
            </li>
          </ol>
          <p>
            Keep every secret in <code>.env.local</code>. Do not paste them into
            chat or commit them to Git.
          </p>
        </details>
      )}

      <aside className="billing-safety-note">
        <Icon name="shield" size={16} />
        <p>
          <strong>Test mode only.</strong> Use test payment details. Pro access
          starts after our server verifies the subscription with the payment provider.
        </p>
      </aside>
    </AppShell>
  );
}

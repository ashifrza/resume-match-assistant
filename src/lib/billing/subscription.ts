import type Stripe from "stripe";

type Binding = {
  user_id: string;
  provider_customer_id: string;
  provider_subscription_id: string | null;
  status: string;
};

const statuses = new Set([
  "incomplete", "incomplete_expired", "trialing", "active", "past_due",
  "canceled", "unpaid", "paused",
]);

export function isEnded(status: string) {
  return status === "canceled" || status === "incomplete_expired";
}

export function subscriptionUpdate(
  binding: Binding,
  subscription: Stripe.Subscription,
  expectedPrice: string,
) {
  const customer = typeof subscription.customer === "string"
    ? subscription.customer : subscription.customer.id;
  if (subscription.livemode !== false || customer !== binding.provider_customer_id) return null;
  if (!statuses.has(subscription.status)) throw new Error("Unknown Stripe subscription status");

  const same = binding.provider_subscription_id === subscription.id;
  // A late event cannot replace an ongoing subscription, resurrect an ended
  // subscription or attach an already ended subscription to a new checkout.
  if (same && isEnded(binding.status) && !isEnded(subscription.status)) return null;
  if (!same && (isEnded(subscription.status) ||
    (binding.provider_subscription_id && !isEnded(binding.status)))) return null;

  const { data, has_more: hasMore } = subscription.items;
  const item = data[0];
  const periodEnd = item?.current_period_end;
  const hasPeriod = Number.isSafeInteger(periodEnd) && periodEnd > 0;
  const matches = subscription.metadata.app_user_id === binding.user_id &&
    data.length === 1 && !hasMore && item.quantity === 1 &&
    item.price.id === expectedPrice && item.price.livemode === false &&
    item.price.type === "recurring" && hasPeriod;

  // Ignore unrelated purchases. If a linked subscription changes away from
  // Pro, remove its entitlement while keeping the actual status for the portal.
  if (!matches && !same) return null;
  return {
    provider_subscription_id: subscription.id,
    provider_price_id: item?.price.id ?? null,
    plan_key: matches && ["active", "trialing"].includes(subscription.status) ? "pro" : "free",
    status: subscription.status,
    current_period_ends_at: hasPeriod ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: subscription.cancel_at_period_end,
  };
}

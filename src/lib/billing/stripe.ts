import "server-only";
import Stripe from "stripe";

export function getStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY_MISSING");
  if (!secretKey.startsWith("sk_test_")) throw new Error("STRIPE_TEST_KEY_REQUIRED");
  return new Stripe(secretKey);
}

export function isStripeTestCheckoutConfigured() {
  return Boolean(
    process.env.STRIPE_SECRET_KEY?.trim().startsWith("sk_test_") &&
      process.env.STRIPE_PRICE_ID?.trim().startsWith("price_") &&
      process.env.STRIPE_WEBHOOK_SECRET?.trim().startsWith("whsec_") &&
      (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim(),
  );
}

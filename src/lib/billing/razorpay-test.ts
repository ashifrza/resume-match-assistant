import { createHmac, timingSafeEqual } from "node:crypto";

export function testConfig(env: NodeJS.ProcessEnv) {
  const key = env.RAZORPAY_KEY_ID?.trim();
  const secret = env.RAZORPAY_KEY_SECRET?.trim();
  const plan = env.RAZORPAY_PLAN_ID?.trim();
  const webhook = env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!key || !/^rzp_test_[a-zA-Z0-9]+$/.test(key) || !secret ||
      !plan || !/^plan_[a-zA-Z0-9]+$/.test(plan) ||
      !webhook || webhook.length < 16 || webhook === secret ||
      !(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)?.trim()) return null;
  return { key, secret, plan, webhook };
}

export function validSignature(body: Buffer, signature: string | null, secret: string) {
  if (!signature || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

const events = new Set([
  "subscription.authenticated", "subscription.activated", "subscription.charged",
  "subscription.completed", "subscription.updated", "subscription.pending",
  "subscription.halted", "subscription.cancelled", "subscription.paused", "subscription.resumed",
]);

export function subscriptionEvent(body: Buffer) {
  const event = JSON.parse(body.toString("utf8"));
  const sub = event?.payload?.subscription?.entity;
  if (event?.entity !== "event" || !events.has(event.event) || sub?.entity !== "subscription" ||
      typeof sub.id !== "string" || !/^sub_[A-Za-z0-9]+$/.test(sub.id)) return null;
  return sub.id as string;
}

export function hostedLink(url: unknown) {
  if (typeof url !== "string") return null;
  const parsed = new URL(url);
  if (!["https://rzp.io", "https://rzp.io.in"].includes(parsed.origin) ||
      parsed.username || parsed.password || parsed.pathname === "/") return null;
  return parsed.href;
}

export type RazorpaySubscription = {
  id: string;
  entity: string;
  plan_id: string;
  quantity: number;
  notes?: { app_user_id?: string };
  status: string;
  paid_count: number;
  current_end: number | null;
  short_url?: string | null;
};

const statuses = new Map([
  ["created", "incomplete"], ["authenticated", "incomplete"],
  ["active", "active"], ["pending", "past_due"], ["halted", "unpaid"],
  ["paused", "paused"], ["cancelled", "canceled"], ["completed", "canceled"],
  ["expired", "incomplete_expired"],
]);

export function razorpayUpdate(
  sub: RazorpaySubscription, userId: string, subscriptionId: string, plan: string,
) {
  if (sub.entity !== "subscription" || sub.id !== subscriptionId ||
      sub.notes?.app_user_id !== userId || sub.plan_id !== plan || sub.quantity !== 1) {
    throw new Error("Unexpected Razorpay subscription");
  }
  const status = statuses.get(sub.status);
  if (!status) throw new Error("Unexpected Razorpay status");
  const end = sub.current_end;
  const period = end && Number.isSafeInteger(end) && end > 0 ? new Date(end * 1000) : null;
  const paid = status === "active" && Number.isSafeInteger(sub.paid_count) &&
    sub.paid_count > 0 && period && period.getTime() > Date.now();
  return {
    status,
    plan_key: paid ? "pro" : "free",
    current_period_ends_at: period?.toISOString() ?? null,
  };
}

// The API host is shared by live and test mode. Never accept client-supplied
// credentials, plan IDs, amounts, API URLs or subscription notes.
export function razorpayClient(env: NodeJS.ProcessEnv) {
  const config = testConfig(env);
  if (!config) throw new Error("Razorpay test configuration required");
  const { key, secret, plan } = config;
  const auth = Buffer.from(key + ":" + secret).toString("base64");
  async function api(path: string, payload?: object) {
    const response = await fetch("https://api.razorpay.com/v1/" + path, {
      headers: { Authorization: "Basic " + auth, "Content-Type": "application/json" },
      method: payload ? "POST" : "GET",
      body: payload ? JSON.stringify(payload) : undefined,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("Razorpay request failed");
    return response.json();
  }
  function path(id: string) {
    if (!/^sub_[a-zA-Z0-9]+$/.test(id)) throw new Error("Invalid subscription ID");
    return "subscriptions/" + id;
  }
  return {
    plan,
    async start(userId: string): Promise<RazorpaySubscription> {
      const price = await api("plans/" + plan);
      if (price.id !== plan || price.period !== "monthly" || price.interval !== 1 ||
          price.item?.currency !== "INR" || price.item.amount !== 49900) {
        throw new Error("Expected the monthly INR 499 test plan");
      }
      return api("subscriptions", {
        plan_id: plan, quantity: 1, total_count: 12, customer_notify: false,
        expire_by: Math.floor(Date.now() / 1000) + 3600,
        notes: { app_user_id: userId },
      });
    },
    fetch(id: string): Promise<RazorpaySubscription> {
      return api(path(id));
    },
    cancel(id: string): Promise<RazorpaySubscription> {
      return api(path(id) + "/cancel", { cancel_at_cycle_end: false });
    },
  };
}

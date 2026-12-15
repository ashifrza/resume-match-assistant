import { syncRazorpay } from "@/lib/billing/razorpay";
import { razorpayClient, subscriptionEvent, testConfig, validSignature } from "@/lib/billing/razorpay-test";
import { recordFailure } from "@/lib/monitoring";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const config = testConfig(process.env);
  if (!config) return Response.json({ error: "Webhook unavailable." }, { status: 503 });
  const body = Buffer.from(await request.arrayBuffer());
  if (!validSignature(body, request.headers.get("x-razorpay-signature"), config.webhook)) {
    recordFailure("razorpay.signature", 400);
    return Response.json({ error: "Invalid webhook signature." }, { status: 400 });
  }
  let id;
  try {
    id = subscriptionEvent(body);
  } catch {
    return Response.json({ error: "Invalid webhook payload." }, { status: 400 });
  }
  if (!id) return Response.json({ received: true, ignored: true });
  try {
    const synced = await syncRazorpay(id, razorpayClient(process.env));
    return Response.json({ received: true, ignored: !synced });
  } catch {
    recordFailure("razorpay.sync", 503);
    return Response.json({ error: "Subscription sync failed." }, { status: 503 });
  }
}

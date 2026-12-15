import { NextResponse } from "next/server";
import { razorpayAction } from "@/lib/billing/razorpay";
import { testConfig } from "@/lib/billing/razorpay-test";
import { recordFailure } from "@/lib/monitoring";
import { limitAccount } from "@/lib/security/rate-limit";
import { getAppUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

function billing(state: string) {
  const url = new URL("/billing", getAppUrl());
  url.searchParams.set("checkout", state);
  return NextResponse.redirect(url, 303);
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(getAppUrl()).origin) {
    return Response.json({ error: "Invalid billing request." }, { status: 403 });
  }
  if (!testConfig(process.env)) return billing("razorpay-unavailable");
  const action = new URL(request.url).searchParams.get("action");
  if (action !== "checkout" && action !== "refresh" && action !== "cancel") {
    return Response.json({ error: "Unknown billing action." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return billing("sign-in-required");
  const limit = await limitAccount("billing", userId);
  if (limit) return billing("razorpay-limited");
  try {
    const result = await razorpayAction(userId, action);
    return result.startsWith("https://") ? NextResponse.redirect(result, 303) : billing(result);
  } catch {
    recordFailure(action === "checkout" ? "razorpay.checkout" : "razorpay.sync");
    return billing("razorpay-unavailable");
  }
}

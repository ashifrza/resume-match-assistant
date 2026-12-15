import { recordFailure } from "@/lib/monitoring";
import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { headers } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import { createWindowStore, limits, type Scope } from "./rate-window";

// Route handlers and server actions may run in different bundles in one process.
const state = globalThis as typeof globalThis & {
  matchwiseLimits?: { take: ReturnType<typeof createWindowStore>; salt: Buffer };
};
const local = state.matchwiseLimits ??= { take: createWindowStore(), salt: randomBytes(32) };

type LimitResult = { status: 429 | 503; message: string; retryAfter: number } | null;

async function take(scope: Scope, identity: string): Promise<LimitResult> {
  const { max, seconds } = limits[scope];
  try {
    const shared = process.env.VERCEL === "1" || process.env.RATE_LIMIT_STORE === "supabase";
    const secret = shared ? process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY : local.salt;
    if (!secret) throw new Error("Missing server key");
    const key = createHmac("sha256", secret).update(`matchwise:limit:${scope}:${identity}`).digest("hex");
    let retryAfter: number;
    if (shared) {
      const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, String(secret), {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data, error } = await db.rpc("take_request_slot", {
        p_key: key, p_limit: max, p_seconds: seconds,
      }).abortSignal(AbortSignal.timeout(4000));
      if (error || !Number.isInteger(data) || data < 0 || data > seconds) throw new Error("Limiter unavailable");
      retryAfter = data;
    } else {
      retryAfter = local.take(key, scope);
    }
    if (!retryAfter) return null;
    const wait = retryAfter === 1 ? "1 second" : `${retryAfter} seconds`;
    return { status: 429, retryAfter, message: `Too many requests. Try again in ${wait}. No AI request was used.` };
  } catch {
    // Never send work to a provider when the shared counter cannot be checked.
    recordFailure("limits.unavailable", 503);
    return { status: 503, retryAfter: 30, message: "We couldn't check the request limit. Try again in 30 seconds." };
  }
}

export async function limitAuth(scope: "login" | "signup" | "recovery", email: string) {
  // Only trust the header populated by our hosting edge.
  if (process.env.VERCEL === "1") {
    const ip = (await headers()).get("x-vercel-forwarded-for")?.trim();
    if (ip && isIP(ip)) {
      const limited = await take("authIp", ip);
      if (limited) return limited;
    }
  }
  return take(scope, email.trim().toLowerCase());
}

export function limitAccount(scope: "upload" | "gemini" | "billing", userId: string) {
  return take(scope, userId);
}

import { NextResponse, type NextRequest } from "next/server";
import { googleEnabled, googleNextCookie } from "@/lib/auth/google";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { getAppUrl, hasSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  function unavailable() {
    return new NextResponse(null, { status: 303, headers: {
      ...headers, Location: "/login?error=google&next=" + encodeURIComponent(next),
    } });
  }
  // Start from a deliberate navigation on our own sign-in page. Never
  // replace another flow's verifier on a cross-site request or prefetch.
  if (request.method !== "GET" || request.headers.get("sec-fetch-site") === "cross-site" ||
      request.headers.get("purpose") === "prefetch" || request.headers.get("sec-purpose")?.includes("prefetch")) {
    return new NextResponse(null, { status: 403, headers });
  }
  if (!hasSupabaseConfig() || !(await googleEnabled())) return unavailable();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: getAppUrl() + "/auth/confirm",
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) return unavailable();
  const response = NextResponse.redirect(data.url, { status: 303, headers });
  // Keep private report paths out of the provider URL and allowlist.
  response.cookies.set(googleNextCookie, next.length <= 1024 ? next : "/dashboard", {
    path: "/auth/confirm", maxAge: 600, sameSite: "lax", httpOnly: true,
    secure: getAppUrl().startsWith("https://"),
  });
  return response;
}

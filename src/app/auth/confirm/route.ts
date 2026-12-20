import { recordFailure } from "@/lib/monitoring";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { googleNextCookie } from "@/lib/auth/google";

const acceptedOtpTypes = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  const googleNext = request.cookies.get(googleNextCookie)?.value;
  const google = !!googleNext && !["next", "type", "token_hash"].some(key => request.nextUrl.searchParams.has(key));
  // Write through the same cookie store as the session exchange. Merging
  // a separate response cookie can drop its zero Max-Age.
  if (googleNext !== undefined) {
    (await cookies()).set(googleNextCookie, "", { path: "/auth/confirm", maxAge: 0, httpOnly: true });
  }
  function finish(path: string) {
    // A root-relative destination preserves the host that received the session cookie.
    return new NextResponse(null, {
      status: 307,
      headers: { Location: path, "Cache-Control": "private, no-store" },
    });
  }
  if (!hasSupabaseConfig()) return finish("/setup");

  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const otpType = request.nextUrl.searchParams.get("type");
  const next = safeNextPath(google ? googleNext : request.nextUrl.searchParams.get("next"));
  const recovery = otpType === "recovery" || next === "/reset-password";
  function failed(reason?: string) {
    const missingVerifier = reason === "pkce_code_verifier_not_found";
    if (missingVerifier) recordFailure("auth.verifier_missing");
    if (google) return finish("/login?error=google&next=" + encodeURIComponent(next));
    if (recovery) return finish(missingVerifier ? "/forgot-password?error=browser" : "/forgot-password?error=expired");
    return finish(missingVerifier ? "/login?error=browser" : "/login?error=callback");
  }
  const hasOtpToken = tokenHash && otpType && acceptedOtpTypes.has(otpType as EmailOtpType);
  if (request.nextUrl.searchParams.has("error") || (code && tokenHash) || (!code && !hasOtpToken)) {
    return failed();
  }

  const supabase = await createClient();
  const { data, error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: otpType as EmailOtpType });
  if (error && error.code !== "pkce_code_verifier_not_found" && (!error.status || error.status >= 500)) {
    recordFailure("auth.callback", error.status);
  }
  if (error || !data.session) return failed(error?.code);
  const recovered = code ? "redirectType" in data && data.redirectType === "recovery" : otpType === "recovery";
  return finish(recovered ? "/reset-password" : next);
}

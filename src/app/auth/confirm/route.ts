import { NextResponse, type NextRequest } from "next/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/safe-next-path";

const acceptedOtpTypes = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  function finish(path: string) {
    const response = NextResponse.redirect(new URL(path, request.url));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  if (!hasSupabaseConfig()) return finish("/setup");

  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const otpType = request.nextUrl.searchParams.get("type");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const recovery = otpType === "recovery" || next === "/reset-password";
  function failed(reason?: string) {
    const missingVerifier = reason === "pkce_code_verifier_not_found";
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
  if (error || !data.session) return failed(error?.code);
  const recovered = code ? "redirectType" in data && data.redirectType === "recovery" : otpType === "recovery";
  return finish(recovered ? "/reset-password" : next);
}

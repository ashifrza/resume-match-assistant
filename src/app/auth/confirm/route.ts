import { NextResponse, type NextRequest } from "next/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/require-user";

const acceptedOtpTypes = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

export async function GET(request: NextRequest) {
  if (!hasSupabaseConfig()) return NextResponse.redirect(new URL("/setup", request.url));

  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const otpType = request.nextUrl.searchParams.get("type");
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));
  const hasOtpToken = tokenHash && otpType && acceptedOtpTypes.has(otpType as EmailOtpType);
  if (!code && !hasOtpToken) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Supabase auth callback did not include a usable code or token hash.");
    }
    return NextResponse.redirect(new URL("/login?error=callback", request.url));
  }

  const supabase = await createClient();
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: otpType as EmailOtpType });
  if (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Supabase auth callback failed:", error.code ?? error.name);
    }
    return NextResponse.redirect(new URL("/login?error=callback", request.url));
  }

  return NextResponse.redirect(new URL(next, request.url));
}

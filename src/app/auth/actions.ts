"use server";

import { recordFailure } from "@/lib/monitoring";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAppUrl, hasSupabaseConfig } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { limitAuth } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

function getRawText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function getText(formData: FormData, key: string) {
  return getRawText(formData, key).trim();
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function configured() {
  if (!hasSupabaseConfig()) redirect("/setup");
}

export async function signInAction(formData: FormData) {
  configured();
  const email = getText(formData, "email").toLowerCase();
  const password = getRawText(formData, "password");
  const next = safeNextPath(getText(formData, "next"));
  if (!validEmail(email) || password.length < 8) {
    redirect(`/login?error=credentials&next=${encodeURIComponent(next)}`);
  }

  const limited = await limitAuth("login", email);
  if (limited) redirect(`/login?error=${limited.status === 429 ? "slow-login" : "busy"}&next=${encodeURIComponent(next)}`);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error && (!error.status || error.status >= 500)) recordFailure("auth.login", error.status);
  if (error?.status === 429) redirect(`/login?error=limited&next=${encodeURIComponent(next)}`);
  if (error)
    redirect(`/login?error=credentials&next=${encodeURIComponent(next)}`);

  revalidatePath("/", "layout");
  redirect(next);
}

export async function signUpAction(formData: FormData) {
  configured();
  const email = getText(formData, "email").toLowerCase();
  const password = getRawText(formData, "password");
  const confirmation = getRawText(formData, "confirmPassword");
  if (!validEmail(email) || password.length < 8 || password !== confirmation) {
    redirect("/signup?error=invalid");
  }

  const limited = await limitAuth("signup", email);
  if (limited) redirect(limited.status === 429 ? "/signup?error=slow-signup" : "/signup?error=busy");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getAppUrl()}/auth/confirm?next=${encodeURIComponent("/dashboard")}`,
    },
  });
  if (error?.code === "over_email_send_rate_limit") recordFailure("auth.email_limit", 429);
  else if (error && (!error.status || error.status >= 500)) recordFailure("auth.signup", error.status);
  if (error?.code === "over_email_send_rate_limit") redirect("/signup?error=email-limit");
  if (error?.status === 429) redirect("/signup?error=limited");
  if (error) {
    redirect("/signup?error=signup");
  }

  revalidatePath("/", "layout");
  redirect(data.session ? "/dashboard" : "/signup?message=check-email");
}

export async function requestPasswordResetAction(formData: FormData) {
  configured();
  const email = getText(formData, "email").toLowerCase();
  if (!validEmail(email)) redirect("/forgot-password?error=email");

  const limited = await limitAuth("recovery", email);
  if (limited) redirect(limited.status === 429 ? "/forgot-password?error=slow-recovery" : "/forgot-password?error=busy");
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getAppUrl()}/auth/confirm?next=${encodeURIComponent("/reset-password")}`,
  });
  if (error?.code === "over_email_send_rate_limit") recordFailure("auth.email_limit", 429);
  else if (error && (!error.status || error.status >= 500)) recordFailure("auth.recovery", error.status);
  if (error?.code === "over_email_send_rate_limit") redirect("/forgot-password?error=email-limit");
  if (error?.status === 429) redirect("/forgot-password?error=limited");
  if (error) {
    redirect("/forgot-password?error=request");
  }

  redirect("/forgot-password?message=sent");
}

export async function updatePasswordAction(formData: FormData) {
  configured();
  const password = getRawText(formData, "password");
  const confirmation = getRawText(formData, "confirmPassword");
  if (password.length < 8) redirect("/reset-password?error=invalid");
  if (password !== confirmation) redirect("/reset-password?error=mismatch");

  const supabase = await createClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || typeof data?.claims?.sub !== "string")
    redirect("/forgot-password?error=expired");

  const { error } = await supabase.auth.updateUser({ password });
  if (error?.code === "same_password") redirect("/reset-password?error=same");
  if (error?.code === "weak_password") redirect("/reset-password?error=weak");
  if (error?.status === 401) redirect("/forgot-password?error=expired");
  if (error && (!error.status || error.status >= 500)) recordFailure("auth.password", error.status);
  if (error) redirect("/reset-password?error=update");

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOutAction() {
  configured();
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) recordFailure("auth.signout", error.status);
  revalidatePath("/", "layout");
  redirect("/login?message=signed-out");
}

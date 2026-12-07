"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAppUrl, hasSupabaseConfig } from "@/lib/supabase/env";
import { safeNextPath } from "@/lib/auth/require-user";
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

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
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

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getAppUrl()}/auth/confirm?next=${encodeURIComponent("/dashboard")}`,
    },
  });
  if (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(
        "Supabase sign-up failed:",
        error.message,
        error.status,
        error.code,
      );
    }
    redirect("/signup?error=signup");
  }

  revalidatePath("/", "layout");
  redirect(data.session ? "/dashboard" : "/signup?message=check-email");
}

export async function requestPasswordResetAction(formData: FormData) {
  configured();
  const email = getText(formData, "email").toLowerCase();
  if (!validEmail(email)) redirect("/forgot-password?error=email");

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getAppUrl()}/auth/confirm?next=${encodeURIComponent("/reset-password")}`,
  });
  if (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error(
        "Supabase password reset request failed:",
        error.message,
        error.status,
        error.code,
      );
    }
    redirect("/forgot-password?error=request");
  }

  redirect("/forgot-password?message=sent");
}

export async function updatePasswordAction(formData: FormData) {
  configured();
  const password = getRawText(formData, "password");
  const confirmation = getRawText(formData, "confirmPassword");
  if (password.length < 8 || password !== confirmation)
    redirect("/reset-password?error=invalid");

  const supabase = await createClient();
  const { data, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || typeof data?.claims?.sub !== "string")
    redirect("/login?error=callback");

  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/reset-password?error=update");

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOutAction() {
  configured();
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login?message=signed-out");
}

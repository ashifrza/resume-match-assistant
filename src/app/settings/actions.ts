"use server";

import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function deleteAccountAction(formData: FormData) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  const accountEmail = claimsData?.claims?.email;
  const confirmation = formData.get("confirmation");
  const confirmationEmail = formData.get("confirmationEmail");

  if (claimsError || typeof userId !== "string" || typeof accountEmail !== "string") {
    redirect("/login?next=%2Fsettings");
  }
  if (confirmation !== "DELETE" || typeof confirmationEmail !== "string" || confirmationEmail.trim().toLowerCase() !== accountEmail.toLowerCase()) {
    redirect("/settings?delete=confirm");
  }

  const { data: subscription, error: subscriptionError } = await supabase
    .from("account_subscriptions")
    .select("provider_subscription_id, status")
    .maybeSingle();
  if (subscriptionError) redirect("/settings?delete=billing-check");
  if (subscription?.provider_subscription_id && subscription.status !== "canceled") {
    redirect("/settings?delete=subscription");
  }

  const secretKey = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!secretKey) redirect("/settings?delete=config");

  const { url } = getSupabaseConfig();
  const admin = createSupabaseAdminClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) redirect("/settings?delete=signout");

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Could not delete Supabase account:", deleteError.message, deleteError.status);
    }
    redirect("/login?error=delete-account");
  }

  revalidatePath("/", "layout");
  redirect("/login?message=account-deleted");
}

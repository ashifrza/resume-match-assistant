"use server";

import { recordFailure } from "@/lib/monitoring";
import { createClient as createSupabaseAdminClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { isEnded } from "@/lib/billing/subscription";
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
  if (subscriptionError) {
    recordFailure("billing.read");
    redirect("/settings?delete=billing-check");
  }
  if (subscription?.provider_subscription_id && !isEnded(subscription.status)) {
    redirect("/settings?delete=subscription");
  }

  const secretKey = (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  if (!secretKey) {
    recordFailure("account.config");
    redirect("/settings?delete=config");
  }

  const { url } = getSupabaseConfig();
  const admin = createSupabaseAdminClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) {
    recordFailure("auth.signout", signOutError.status);
    redirect("/settings?delete=signout");
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) {
    recordFailure("account.delete");
    redirect("/login?error=delete-account");
  }

  revalidatePath("/", "layout");
  redirect("/login?message=account-deleted");
}

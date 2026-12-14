import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<{ error?: string }>;

export const metadata = { title: "Reset password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  if (!hasSupabaseConfig()) redirect("/setup");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (typeof data?.claims?.sub !== "string") redirect("/forgot-password?error=expired");
  const params = await searchParams;
  return <AuthPanel mode="reset" error={params.error} />;
}

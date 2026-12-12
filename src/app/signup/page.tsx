import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<{ error?: string; message?: string }>;

export const metadata = { title: "Create an account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  if (!hasSupabaseConfig()) redirect("/setup");
  const params = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (typeof data?.claims?.sub === "string") redirect("/dashboard");

  return (
    <AuthPanel mode="signup" error={params.error} message={params.message} />
  );
}

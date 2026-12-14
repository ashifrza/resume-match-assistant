import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { safeNextPath } from "@/lib/auth/safe-next-path";
import { hasSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

type SearchParams = Promise<{ error?: string; message?: string; next?: string }>;

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  if (!hasSupabaseConfig()) redirect("/setup");
  const params = await searchParams;
  const nextPath = safeNextPath(params.next);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (typeof data?.claims?.sub === "string") redirect(nextPath);

  return <AuthPanel mode="login" error={params.error} message={params.message} nextPath={nextPath} />;
}

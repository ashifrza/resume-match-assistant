import { redirect } from "next/navigation";
import { AuthPanel } from "@/components/auth-panel";
import { hasSupabaseConfig } from "@/lib/supabase/env";

type SearchParams = Promise<{ error?: string; message?: string }>;

export const metadata = { title: "Forgot password" };

export default async function ForgotPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  if (!hasSupabaseConfig()) redirect("/setup");
  const params = await searchParams;
  return <AuthPanel mode="forgot" error={params.error} message={params.message} />;
}

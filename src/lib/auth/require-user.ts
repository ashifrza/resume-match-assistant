import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseConfig } from "@/lib/supabase/env";

import { safeNextPath } from "./safe-next-path";

export async function requireUser(nextPath: string) {
  if (!hasSupabaseConfig()) redirect("/setup");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const subject = claims?.sub;

  if (error || !claims || typeof subject !== "string") {
    redirect(`/login?next=${encodeURIComponent(safeNextPath(nextPath))}`);
  }

  return {
    id: subject,
    email: typeof claims.email === "string" ? claims.email : "Signed-in account",
  };
}

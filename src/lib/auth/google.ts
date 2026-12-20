import "server-only";
import { getSupabaseConfig } from "@/lib/supabase/env";

export const googleNextCookie = "mw-google-next";

// Only fetch the project's public provider settings. A provider outage
// must never prevent the email form from rendering.
export async function googleEnabled() {
  const { url, publishableKey } = getSupabaseConfig();
  try {
    const response = await fetch(new URL("/auth/v1/settings", url), {
      headers: { apikey: publishableKey },
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(2500),
    });
    return response.ok && (await response.json())?.external?.google === true;
  } catch {
    return false;
  }
}

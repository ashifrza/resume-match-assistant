import { createClient } from "@supabase/supabase-js";
import { withAccount } from "./account.mjs";

// Check the hosted allow list independently of the local development origin.
// Admin-generated links are never mailed, printed, or followed.
const origin = "https://matchwise-preview.vercel.app";
const env = process.env;
const admin = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

try {
  await withAccount(async ({ user }) => {
    for (const next of ["/reset-password", "/dashboard", null]) {
      const url = new URL("/auth/confirm", origin);
      if (next) url.searchParams.set("next", next);
      // Both email flows use the same Supabase redirect allow list. Reuse the
      // temporary account to check both destinations without a second signup.
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email: user.email,
        options: { redirectTo: url.href },
      });
      if (error) throw error;
      if (data.user.id !== user.id) throw new Error("Unexpected test account");
      const target = new URL(data.properties.redirect_to);
      if (target.href !== url.href) {
        console.error("FAIL", next ?? "Google", "redirected to", target.origin, "instead of", url.href);
        process.exitCode = 1;
      } else {
        console.log("PASS Supabase accepted", url.href);
      }
    }
  });
} catch (error) {
  console.error("FAIL Supabase redirect check", error.name, error.status || "");
  process.exitCode = 1;
}

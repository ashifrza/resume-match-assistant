import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { hasSupabaseConfig } from "@/lib/supabase/env";

export const metadata = { title: "Project setup" };

export default function SetupPage() {
  const configured = hasSupabaseConfig();

  return (
    <main className="auth-page">
      <div className="auth-top">
        <Brand />
        <div className="auth-top-actions">
          <ThemeToggle />
          <Link href="/">Back to home</Link>
        </div>
      </div>
      <section className="auth-card setup-card">
        <div className="auth-eyebrow">
          <span className="eyebrow-dot" />
          STEP 2 SETUP
        </div>
        <h1>
          {configured
            ? "Supabase settings found."
            : "Connect your Supabase project."}
        </h1>
        <p className="auth-copy">
          {configured
            ? "The local connection values are present. Sign in to continue."
            : "Accounts need a Supabase project. Create one, add its public connection values locally, and restart the development server."}
        </p>
        {configured ? (
          <Link className="button button-primary" href="/login">
            Continue to sign in <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <ol className="setup-steps">
            <li>
              Create a project in the{" "}
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
              >
                Supabase Dashboard
              </a>
              .
            </li>
            <li>
              Copy the Project URL and publishable key from the project’s
              Connect dialog.
            </li>
            <li>
              Copy <code>.env.example</code> to <code>.env.local</code> in the
              project folder and fill in those two values.
            </li>
            <li>
              In Supabase Auth URL settings, set the local site URL to{" "}
              <code>http://localhost:3000</code> and allow{" "}
              <code>http://localhost:3000/**</code> as a redirect URL.
            </li>
            <li>
              Restart the VS Code terminal server, then return here and open
              sign-in.
            </li>
          </ol>
        )}
        <p className="privacy-note setup-note">
          The publishable key is intended for browser use. Keep service-role
          keys and other secrets out of <code>NEXT_PUBLIC_*</code> variables.
        </p>
      </section>
      <p className="auth-footer">
        This project does not create a Supabase account or project for you.
      </p>
    </main>
  );
}

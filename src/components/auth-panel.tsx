import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthSubmit, PasswordField } from "@/components/auth-controls";
import { googleEnabled } from "@/lib/auth/google";
import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
} from "@/app/auth/actions";

type AuthMode = "login" | "signup" | "forgot" | "reset";

const errorMessages: Record<string, string> = {
  google: "Google sign-in is in private testing. Sign in with your email and password or use Forgot password.",
  same: "Choose a password different from your current one.",
  weak: "Choose a stronger password. Try a longer phrase with a mix of letters, numbers and symbols.",
  mismatch: "The passwords don’t match. Enter the same password in both fields.",
  "slow-login": "Too many sign-in attempts. Wait five minutes before trying again.",
  "slow-signup": "Too many sign-up attempts. Check your inbox or try again in ten minutes.",
  "slow-recovery": "Please wait a minute before requesting another reset email. Use the newest link in your inbox.",
  "email-limit": "The email service has reached its sending limit. Wait before requesting a new link. Repeated requests won’t speed up delivery.",
  browser: "This browser couldn’t verify the link. Request a fresh link, then open it on the same device and in the same browser profile.",
  expired: "This reset link or session is no longer valid. Request a new link here and use only the latest email.",
  limited: "The sign-in service has reached a temporary limit. Wait a while before trying again.",
  busy: "We couldn't check the request limit. Try again in 30 seconds.",
  credentials: "We could not sign you in with those details. Check your email and password and try again.",
  invalid: "Use a valid email, matching passwords, and a password with at least 8 characters.",
  signup: "We could not create the account. Check the email and try again, or sign in if you already registered.",
  email: "Enter a valid email address.",
  request: "We couldn’t send the reset email. Try again later or contact support if this continues.",
  update: "We could not update the password. Request a new reset link and try again.",
  callback: "That email link is invalid or expired. Request a new link and try again.",
  "delete-account": "We signed you out but could not delete the account. Sign in and try again, or contact the project administrator.",
};

const successMessages: Record<string, string> = {
  "check-email": "Check your inbox. Open the latest confirmation link in this browser profile on this device.",
  sent: "If that email matches an account, a reset link is on its way. Open the newest link in this same browser profile.",
  "signed-out": "You have signed out.",
  "account-deleted": "Your account and saved data have been deleted.",
};

export async function AuthPanel({
  mode,
  error,
  message,
  nextPath = "/dashboard",
}: {
  mode: AuthMode;
  error?: string;
  message?: string;
  nextPath?: string;
}) {
  const sent = mode === "forgot" && message === "sent" && !error;
  // Google is restricted to an existing tester by Supabase. Starting OAuth
  // after requesting a reset would also replace the recovery verifier.
  const google = (mode === "login" || (mode === "forgot" && !sent)) && await googleEnabled();
  const content = {
    login: { eyebrow: "WELCOME BACK", title: "Sign in to your workspace.", copy: "Open your saved comparisons and pick up where you left off." },
    signup: { eyebrow: "GET STARTED", title: "Create your account.", copy: "Set up your workspace to start comparing roles." },
    forgot: { eyebrow: "ACCOUNT HELP", title: sent ? "Check your inbox." : "Reset your password.", copy: sent ? "" : "Enter the email you used for Matchwise. We’ll send a one-time link to choose a new password." },
    reset: { eyebrow: "ACCOUNT HELP", title: "Choose a new password.", copy: "Use at least 8 characters. Your new password will replace the old one." },
  }[mode];

  return (
    <main className="auth-page">
      <a className="skip-link" href="#main-content">Skip to form</a>
      <aside className="auth-brand-panel">
        <Brand />
        <div className="auth-brand-copy">
          <h2>Make your next application more specific.</h2>
          <p>Compare what a role asks for with what your resume actually shows.</p>
          <ul>
            <li>Clear evidence and honest gaps</li>
            <li>Saved reports for your account</li>
            <li>Suggestions you can review and question</li>
          </ul>
        </div>
        <p className="auth-brand-footer">Your experience stays yours to describe.</p>
      </aside>
      <section className="auth-content">
        <div className="auth-top"><div className="auth-top-actions"><ThemeToggle /><Link href="/">Back to home</Link></div></div>
        <section className="auth-card" id="main-content" tabIndex={-1}>
        <div className="auth-eyebrow"><span className="eyebrow-dot" />{content.eyebrow}</div>
        <h1>{content.title}</h1>
        {content.copy && <p className="auth-copy">{content.copy}</p>}
        {error && Object.hasOwn(errorMessages, error) && <p className="auth-message auth-error" role="alert">{errorMessages[error]}</p>}
        {message && Object.hasOwn(successMessages, message) && <p className="auth-message auth-success" role="status">{successMessages[message]}</p>}

        {mode === "login" && <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value={nextPath} />
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <PasswordField label="Password" login />
          <AuthSubmit text="Sign in" loading="Signing in…" />
        </form>}

        {mode === "signup" && <form action={signUpAction} className="auth-form">
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <PasswordField label="Password (at least 8 characters)" />
          <PasswordField label="Confirm password" confirm />
          <AuthSubmit text="Create account" loading="Creating account…" />
        </form>}

        {sent && <>
          <p className="auth-copy">If your email opens in another browser, copy the link before clicking it and paste it into this browser. Check Spam if the email hasn’t arrived after a few minutes.</p>
          <Link className="button button-outline" href="/forgot-password">Try again or change email</Link>
        </>}
        {mode === "forgot" && !sent && <form action={requestPasswordResetAction} className="auth-form">
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <AuthSubmit text="Send reset link" loading="Requesting link…" />
        </form>}
        {google && <>
          <div className="auth-divider" id="google-access">Private testing only</div>
          <GoogleButton nextPath={mode === "forgot" ? "/settings" : nextPath} />
        </>}

        {mode === "reset" && <form action={updatePasswordAction} className="auth-form">
          <PasswordField label="New password" />
          <PasswordField label="Confirm new password" confirm />
          <AuthSubmit text="Save new password" loading="Saving password…" />
        </form>}

        {mode === "login" && <p className="auth-footnote"><span>New here? <Link href={"/signup?next=" + encodeURIComponent(nextPath)}>Create an account</Link></span></p>}
        {mode === "signup" && <p className="auth-footnote">Already have an account? <Link href="/login">Sign in</Link></p>}
        {(mode === "forgot" || mode === "reset") && <p className="auth-footnote"><Link href="/login">Return to sign in</Link>{mode === "reset" && <Link href="/forgot-password">Request a fresh link</Link>}</p>}
        <p className="auth-privacy">Authentication is handled by Supabase. Passwords are never stored by this app.</p>
        </section>
      </section>
    </main>
  );
}

function GoogleButton({ nextPath }: { nextPath: string }) {
  // Plain navigation avoids prefetching a new PKCE verifier.
  return (
    <a className="button button-outline auth-google" aria-describedby="google-access" href={"/auth/google?next=" + encodeURIComponent(nextPath)}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.17v2.84A11 11 0 0 0 12 23Z" />
        <path fill="#FBBC05" d="M5.84 14.11a6.65 6.65 0 0 1 0-4.22V7.05H2.17a11 11 0 0 0 0 9.9l3.67-2.84Z" />
        <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1 11 11 0 0 0 2.17 7.05l3.67 2.84C6.71 7.29 9.14 5.36 12 5.36Z" />
      </svg>
      Continue with Google
    </a>
  );
}

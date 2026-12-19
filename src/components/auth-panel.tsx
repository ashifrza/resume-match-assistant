import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  requestPasswordResetAction,
  signInAction,
  signUpAction,
  updatePasswordAction,
} from "@/app/auth/actions";

type AuthMode = "login" | "signup" | "forgot" | "reset";

const errorMessages: Record<string, string> = {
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
  sent: "If an account uses that email, you’ll receive a reset link. Open the latest link in this browser profile on this device.",
  "signed-out": "You have signed out.",
  "account-deleted": "Your account and saved data have been deleted.",
};

export function AuthPanel({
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
  const content = {
    login: { eyebrow: "WELCOME BACK", title: "Sign in to your workspace.", copy: "Open your saved comparisons and pick up where you left off." },
    signup: { eyebrow: "GET STARTED", title: "Create your account.", copy: "Set up your workspace to start comparing roles." },
    forgot: { eyebrow: "ACCOUNT HELP", title: "Reset your password.", copy: "We will send a secure reset link if an account matches that email." },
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
        <p className="auth-copy">{content.copy}</p>
        {error && Object.hasOwn(errorMessages, error) && <p className="auth-message auth-error" role="alert">{errorMessages[error]}</p>}
        {message && Object.hasOwn(successMessages, message) && <p className="auth-message auth-success" role="status">{successMessages[message]}</p>}

        {mode === "login" && <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value={nextPath} />
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required minLength={8} /></label>
          <button className="button button-primary" type="submit">Sign in <span aria-hidden="true">→</span></button>
        </form>}

        {mode === "signup" && <form action={signUpAction} className="auth-form">
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <label>Password<input name="password" type="password" autoComplete="new-password" required minLength={8} /></label>
          <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} /></label>
          <button className="button button-primary" type="submit">Create account <span aria-hidden="true">→</span></button>
        </form>}

        {mode === "forgot" && <form action={requestPasswordResetAction} className="auth-form">
          <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254} /></label>
          <button className="button button-primary" type="submit">Send reset link <span aria-hidden="true">→</span></button>
        </form>}

        {mode === "reset" && <form action={updatePasswordAction} className="auth-form">
          <label>New password<input name="password" type="password" autoComplete="new-password" required minLength={8} /></label>
          <label>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} /></label>
          <button className="button button-primary" type="submit">Save new password <span aria-hidden="true">→</span></button>
        </form>}

        {mode === "login" && <p className="auth-footnote"><Link href="/forgot-password">Forgot password?</Link><span>New here? <Link href="/signup">Create an account</Link></span></p>}
        {mode === "signup" && <p className="auth-footnote">Already have an account? <Link href="/login">Sign in</Link></p>}
        {(mode === "forgot" || mode === "reset") && <p className="auth-footnote"><Link href="/login">Return to sign in</Link></p>}
        <p className="auth-privacy">Authentication is handled by Supabase. Passwords are never stored by this app.</p>
        </section>
      </section>
    </main>
  );
}

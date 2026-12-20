import { AppShell } from "@/components/app-shell";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { deleteAccountAction } from "@/app/settings/actions";
import { requireUser } from "@/lib/auth/require-user";
import { getAnalysisUsage } from "@/lib/usage/analysis-quota";

type SettingsSearchParams = Promise<{ delete?: string | string[] }>;

const deleteMessages: Record<string, string> = {
  confirm: "The confirmation did not match. Nothing was deleted. Check the phrase and email, then try again.",
  subscription: "Cancel your test subscription from Plan & billing first. Wait for the cancellation to sync, then delete your account.",
  "billing-check": "We could not verify your subscription status, so the account was kept. Try again after refreshing Plan & billing.",
  config: "Account deletion needs the server-only SUPABASE_SECRET_KEY in .env.local. Add it and restart the app.",
  signout: "We could not end your active sessions, so the account was kept. Try again.",
};

export const metadata = { title: "Account settings" };

export default async function SettingsPage({ searchParams }: { searchParams: SettingsSearchParams }) {
  const [user, usage, params] = await Promise.all([
    requireUser("/settings"),
    getAnalysisUsage(),
    searchParams,
  ]);
  const deleteState = typeof params.delete === "string" ? params.delete : "";

  return (
    <AppShell active="settings" userEmail={user.email} usage={usage}>
      <header className="page-heading">
        <div><div className="breadcrumb">Workspace / Account</div><h1>Account settings.</h1><p>Manage the data saved to this Matchwise account.</p></div>
      </header>

      <section className="panel account-data-panel">
        <span className="report-eyebrow"><Icon name="shield" size={14} />SIGN-IN</span>
        <h2>Account password</h2>
        <p>You’re signed in. You can set a Matchwise password here without waiting for a reset email.</p>
        <Link className="button button-outline" href="/reset-password">Set or change password</Link>
      </section>

      <section className="panel account-data-panel">
        <span className="report-eyebrow"><Icon name="shield" size={14} />YOUR SAVED DATA</span>
        <h2>Export your reports</h2>
        <p>Download your saved report results, resume text, and job descriptions as a private JSON file. <Link href="/help#privacy">How we handle your data</Link></p>
        <a className="button button-outline" href="/api/history/export" download><Icon name="file" size={15} />Export my data</a>
      </section>

      <section className="account-danger-zone" aria-labelledby="delete-account-title">
        <div className="account-danger-copy">
          <p className="report-eyebrow">PERMANENT ACTION</p>
          <h2 id="delete-account-title">Delete this account</h2>
          <p>This permanently deletes your account, saved reports, resume text, job descriptions, and local subscription record. You cannot undo it. Download your data first if you want to keep a copy.</p>
        </div>
        {Object.hasOwn(deleteMessages, deleteState) && <p className="history-delete-message error" role="alert">{deleteMessages[deleteState]}</p>}
        <form className="account-delete-form" action={deleteAccountAction}>
          <label htmlFor="delete-confirmation">Type <strong>DELETE</strong> to confirm</label>
          <input id="delete-confirmation" name="confirmation" autoComplete="off" required pattern="DELETE" />
          <label htmlFor="delete-confirmation-email">Enter your account email: <strong>{user.email}</strong></label>
          <input id="delete-confirmation-email" name="confirmationEmail" type="email" autoComplete="email" required />
          <button className="button button-danger" type="submit">Permanently delete account</button>
        </form>
      </section>
    </AppShell>
  );
}

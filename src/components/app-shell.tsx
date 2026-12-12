import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Icon, type IconName } from "@/components/icon";
import { signOutAction } from "@/app/auth/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { formatQuotaReset, getAnalysisUsage, type AnalysisUsage } from "@/lib/usage/analysis-quota";

type AppSection = "dashboard" | "analyze" | "history" | "billing" | "settings";
const navigation: { label: string; href: string; key: AppSection; icon: IconName }[] = [
  { label: "Overview", href: "/dashboard", key: "dashboard", icon: "overview" },
  { label: "New analysis", href: "/analyze", key: "analyze", icon: "analyze" },
  { label: "History", href: "/history", key: "history", icon: "history" },
  { label: "Plan & billing", href: "/billing", key: "billing", icon: "card" },
  { label: "Account", href: "/settings", key: "settings", icon: "account" },
];

export async function AppShell({ active, children, userEmail, usage: providedUsage }: { active: AppSection; children: ReactNode; userEmail: string; usage?: AnalysisUsage }) {
  const initials = userEmail.slice(0, 2).toUpperCase();
  const usage = providedUsage ?? await getAnalysisUsage();
  const usagePercent = usage.available ? Math.min(100, (usage.used / usage.limit) * 100) : 0;

  return (
    <div className="app-layout">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <div className="sidebar-brand-row"><Brand /><ThemeToggle /></div>
        <span className="nav-label">Workspace</span>
        <nav className="side-nav" aria-label="Workspace">
          {navigation.map((item) => (
            <Link key={item.key} href={item.href} className={active === item.key ? "active" : undefined} aria-current={active === item.key ? "page" : undefined}>
              <Icon name={item.icon} size={17} />{item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-quota">
            <div className="quota-heading"><span>Monthly AI requests</span><span className="quota-count usage-count">{usage.available ? `${usage.used} / ${usage.limit}` : "– / 5"}</span></div>
            <div className="quota-track"><span style={{ width: `${usagePercent}%` }} /></div>
            <p>{usage.available ? formatQuotaReset(usage.resetsAt) : "Usage limit unavailable"}</p>
          </div>
          <div className="profile-row">
            <span className="avatar">{initials}</span>
            <span className="profile-identity"><strong title={userEmail}>{userEmail}</strong><small>Supabase account</small></span>
            <form className="signout-form" action={signOutAction}><button className="signout-button" type="submit">Sign out</button></form>
          </div>
        </div>
      </aside>
      <main className="app-main">
        <div className="mobile-topbar"><Brand /><div className="mobile-topbar-actions"><ThemeToggle /><Link className="button button-small button-dark" href="/analyze"><Icon name="plus" size={15} /> New</Link></div></div>
        <div className="demo-banner"><Icon name="shield" size={14} />{usage.available ? ` Gemini analysis is limited to ${usage.limit} requests per account each UTC month.` : " Run the monthly usage-limit migration in Supabase before submitting another AI analysis."}</div>
        <div className="app-content" id="main-content" tabIndex={-1}>{children}</div>
        <nav className="mobile-nav" aria-label="Workspace">
          {navigation.map((item) => <Link key={item.key} href={item.href} className={active === item.key ? "active" : undefined} aria-current={active === item.key ? "page" : undefined}><Icon name={item.icon} size={17} /><span>{item.label}</span></Link>)}
        </nav>
      </main>
    </div>
  );
}

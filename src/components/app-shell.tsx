import type { ReactNode } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { Icon, type IconName } from "@/components/icon";
import { signOutAction } from "@/app/auth/actions";

type AppSection = "dashboard" | "analyze" | "history";
const navigation: { label: string; href: string; key: AppSection; icon: IconName }[] = [
  { label: "Overview", href: "/dashboard", key: "dashboard", icon: "overview" },
  { label: "New analysis", href: "/analyze", key: "analyze", icon: "analyze" },
  { label: "History", href: "/history", key: "history", icon: "history" },
];

export function AppShell({ active, children, userEmail }: { active: AppSection; children: ReactNode; userEmail: string }) {
  const initials = userEmail.slice(0, 2).toUpperCase();

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <Brand />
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
            <div className="quota-heading"><span>Demo usage</span><span className="quota-count">2 / 5</span></div>
            <div className="quota-track"><span /></div>
            <p>Sample limit for this prototype</p>
          </div>
          <div className="profile-row">
            <span className="avatar">{initials}</span>
            <span className="profile-identity"><strong title={userEmail}>{userEmail}</strong><small>Supabase account</small></span>
            <form className="signout-form" action={signOutAction}><button className="signout-button" type="submit">Sign out</button></form>
          </div>
        </div>
      </aside>
      <main className="app-main">
        <div className="mobile-topbar"><Brand /><Link className="button button-small button-dark" href="/analyze"><Icon name="plus" size={15} /> New</Link></div>
        <div className="demo-banner"><Icon name="shield" size={14} /> Gemini analysis is active on New analysis. Overview metrics and recent comparison examples are sample data.</div>
        <div className="app-content">{children}</div>
        <nav className="mobile-nav" aria-label="Workspace">
          {navigation.map((item) => <Link key={item.key} href={item.href} className={active === item.key ? "active" : undefined} aria-current={active === item.key ? "page" : undefined}><Icon name={item.icon} size={17} /><span>{item.label}</span></Link>)}
        </nav>
      </main>
    </div>
  );
}

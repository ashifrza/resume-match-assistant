import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { sampleHistory, sampleResult } from "@/lib/demo-data";
import { requireUser } from "@/lib/auth/require-user";
import { formatQuotaReset, getAnalysisUsage } from "@/lib/usage/analysis-quota";

export default async function DashboardPage() {
  const user = await requireUser("/dashboard");
  const usage = await getAnalysisUsage();
  const usagePercent = usage.available ? Math.min(100, (usage.used / usage.limit) * 100) : 0;
  return (
    <AppShell active="dashboard" userEmail={user.email}>
      <header className="page-heading">
        <div><div className="breadcrumb">Workspace / Overview</div><h1>Your job search, at a glance.</h1><p>A sample workspace to show how Resume Match Assistant will work.</p></div>
        <Link className="button button-primary" href="/analyze"><Icon name="plus" size={16} /> Start an analysis</Link>
      </header>
      <section className="usage-card" aria-label="Monthly Gemini request limit">
        <div><div className="usage-label">YOUR MONTHLY USAGE</div><h2>Build a clearer application, one role at a time.</h2><p>Compare the evidence in a resume with the needs of a specific job.</p></div>
        <div className="usage-meter"><div className="usage-meter-top"><span>Gemini requests</span><span>{usage.available ? `${usage.used} of ${usage.limit} used` : "Usage unavailable"}</span></div><div className="quota-track"><span style={{ width: `${usagePercent}%` }} /></div><p className="usage-reset">{usage.available ? formatQuotaReset(usage.resetsAt) : "Run the usage-limit migration in Supabase."}</p></div>
        <Link className="button button-outline" href="/history">View history <Icon name="arrow-right" size={14} /></Link>
      </section>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header"><h2>Recent comparisons</h2><Link href="/history">See all</Link></div>
          <div className="report-list">
            {sampleHistory.slice(0, 3).map((item, index) => <div className="report-row" key={item.role}>
              <span className="report-icon"><Icon name={index === 1 ? "briefcase" : "file"} size={16} /></span>
              <span className="report-main"><strong>{item.role}</strong><span>{item.company} · {item.date}</span></span>
              <span className={`report-status ${item.status === "partial" ? "partial" : ""}`}>{item.match}</span>
            </div>)}
          </div>
        </section>
        <section className="panel tips-panel">
          <div className="panel-header"><h2>Make the feedback useful</h2></div>
          <div className="tip-item"><span className="tip-icon"><Icon name="search" size={14} /></span><div><strong>Use a specific job post</strong><p>Generic job titles do not reveal which skills matter for this role.</p></div></div>
          <div className="tip-item"><span className="tip-icon"><Icon name="check" size={14} /></span><div><strong>Keep every claim honest</strong><p>A missing skill is a question to check, not permission to invent experience.</p></div></div>
          <div className="tip-item"><span className="tip-icon"><Icon name="file" size={14} /></span><div><strong>Give enough context</strong><p>Include the bullets that show what you did and what changed.</p></div></div>
        </section>
      </div>
      <section className="panel result-section">
        <div className="panel-header"><h2>Sample insight</h2><span className="sample-chip">FICTIONAL EXAMPLE</span></div>
        <div className="report-list"><div className="report-row"><span className="report-icon"><Icon name="sparkles" size={16} /></span><span className="report-main"><strong>{sampleResult.title}</strong><span>{sampleResult.summary}</span></span><Link className="button button-small button-outline" href="/analyze">Try the flow</Link></div></div>
      </section>
    </AppShell>
  );
}

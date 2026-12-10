import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { requireUser } from "@/lib/auth/require-user";
import { formatQuotaReset, getAnalysisUsage } from "@/lib/usage/analysis-quota";
import { createClient } from "@/lib/supabase/server";

type DashboardAnalysisRow = {
  id: string;
  role_title: string;
  company_name: string | null;
  created_at: string;
  match_score: number | null;
  summary: string | null;
};

export default async function DashboardPage() {
  const [user, usage, analysesResult] = await Promise.all([
    requireUser("/dashboard"),
    getAnalysisUsage(),
    (async () => {
      const supabase = await createClient();
      return supabase
        .from("resume_analyses")
        .select("id, role_title, company_name, created_at, match_score, summary", { count: "exact" })
        .order("created_at", { ascending: false })
        .limit(3);
    })(),
  ]);
  const analyses = (analysesResult.data ?? []) as DashboardAnalysisRow[];
  const totalAnalyses = analysesResult.count ?? 0;
  const latestReport = analyses.find((item) => item.match_score !== null) ?? null;
  const latestScore = latestReport?.match_score ?? 0;
  const usagePercent = usage.available ? Math.min(100, (usage.used / usage.limit) * 100) : 0;

  if (analysesResult.error && process.env.NODE_ENV !== "production") {
    console.error("Could not load dashboard comparisons:", analysesResult.error.message, analysesResult.error.code);
  }

  return (
    <AppShell active="dashboard" userEmail={user.email} usage={usage}>
      <header className="page-heading">
        <div><div className="breadcrumb">Workspace / Overview</div><h1>Your job search, at a glance.</h1><p>Your saved comparisons and monthly AI usage, all in one place.</p></div>
        <Link className="button button-primary" href="/analyze"><Icon name="plus" size={16} /> Start an analysis</Link>
      </header>
      <section className="usage-card" aria-label="Monthly Gemini request limit">
        <div><div className="usage-label">YOUR MONTHLY USAGE</div><h2>Build a clearer application, one role at a time.</h2><p>Compare the evidence in a resume with the needs of a specific job.</p></div>
        <div className="usage-meter"><div className="usage-meter-top"><span>Gemini requests</span><span className="usage-count">{usage.available ? `${usage.used} of ${usage.limit} used` : "Usage unavailable"}</span></div><div className="quota-track"><span style={{ width: `${usagePercent}%` }} /></div><p className="usage-reset">{usage.available ? formatQuotaReset(usage.resetsAt) : "Run the usage-limit migration in Supabase."}</p></div>
        <Link className="button button-outline" href="/history">View history <Icon name="arrow-right" size={14} /></Link>
      </section>
      <section className="dashboard-stats" aria-label="Your comparison activity">
        <article className="panel dashboard-stat"><span>Saved comparisons</span><strong>{analysesResult.error ? "—" : totalAnalyses}</strong><small>In your private history</small></article>
        <article className="panel dashboard-stat"><span>Latest match score</span><div className="dashboard-score-row"><span className="dashboard-score-ring" aria-hidden="true"><svg viewBox="0 0 44 44"><circle className="dashboard-score-track" cx="22" cy="22" r="18" /><circle className="dashboard-score-progress" cx="22" cy="22" r="18" strokeDasharray="113.1" strokeDashoffset={113.1 * (1 - latestScore / 100)} /></svg></span><strong className="score-value">{latestReport ? `${latestScore}%` : "—"}</strong></div><small>{latestReport ? latestReport.role_title : "Run an analysis to see a score"}</small></article>
        <article className="panel dashboard-stat"><span>Current plan</span><strong className="usage-count">{usage.available ? `${usage.limit} / month` : "Unavailable"}</strong><small>Gemini requests this UTC month</small></article>
      </section>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header"><h2>Recent comparisons</h2><Link href="/history">See all</Link></div>
          {analysesResult.error ? <div className="history-empty-state" role="alert">Your comparisons could not load. Check the database migration, then refresh this page.</div> : analyses.length === 0 ? (
            <div className="history-empty-state">No saved comparisons yet. Start an analysis to build your private history.</div>
          ) : <div className="report-list">
            {analyses.map((item) => <Link className="report-row dashboard-report-row" href={`/reports/${item.id}`} key={item.id}>
              <span className="report-icon"><Icon name="briefcase" size={16} /></span>
              <span className="report-main"><strong>{item.role_title}</strong><span>{item.company_name || "No company"} · {new Date(item.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</span></span>
              <span className={`report-status ${item.match_score === null ? "partial" : ""}`}>{item.match_score === null ? "Draft" : `${item.match_score}% match`}</span>
            </Link>)}
          </div>}
        </section>
        <section className="panel tips-panel">
          <div className="panel-header"><h2>Make the feedback useful</h2></div>
          <div className="tip-item"><span className="tip-icon"><Icon name="search" size={14} /></span><div><strong>Use a specific job post</strong><p>Generic job titles do not reveal which skills matter for this role.</p></div></div>
          <div className="tip-item"><span className="tip-icon"><Icon name="check" size={14} /></span><div><strong>Keep every claim honest</strong><p>A missing skill is a question to check, not permission to invent experience.</p></div></div>
          <div className="tip-item"><span className="tip-icon"><Icon name="file" size={14} /></span><div><strong>Give enough context</strong><p>Include the bullets that show what you did and what changed.</p></div></div>
        </section>
      </div>
      <section className="panel result-section">
        <div className="panel-header"><h2>Latest report insight</h2>{latestReport && <Link href={`/reports/${latestReport.id}`}>Open report</Link>}</div>
        {analysesResult.error ? <div className="history-empty-state">Your latest report is unavailable right now.</div> : latestReport ? (
          <div className="dashboard-insight"><span className="report-icon"><Icon name="sparkles" size={16} /></span><div><strong>{latestReport.role_title}{latestReport.company_name ? ` · ${latestReport.company_name}` : ""}</strong><p>{latestReport.summary || "Open the report to review its evidence and recommendations."}</p></div><span className="report-status">{latestReport.match_score}% match</span></div>
        ) : <div className="history-empty-state">Your saved reports will appear here after you run your first comparison.</div>}
      </section>
    </AppShell>
  );
}

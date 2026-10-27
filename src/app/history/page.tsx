import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

type AnalysisHistoryRow = {
  id: string;
  role_title: string;
  company_name: string | null;
  created_at: string;
  match_score: number | null;
  summary: string | null;
};

export default async function HistoryPage() {
  const user = await requireUser("/history");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resume_analyses")
    .select("id, role_title, company_name, created_at, match_score, summary")
    .order("created_at", { ascending: false })
    .limit(50);
  const analyses = (data ?? []) as AnalysisHistoryRow[];

  if (error && process.env.NODE_ENV !== "production") {
    console.error("Could not load saved analyses:", error.message, error.code);
  }

  return (
    <AppShell active="history" userEmail={user.email}>
      <header className="page-heading">
        <div><div className="breadcrumb">Workspace / History</div><h1>Your comparison history.</h1><p>Your saved reports and drafts belong to your Supabase account.</p></div>
      </header>
      <section className="panel">
        <div className="history-toolbar">
          <span>{error ? "History could not load" : `${analyses.length} saved ${analyses.length === 1 ? "comparison" : "comparisons"}`}</span>
          {!error && <span className="sample-chip">PRIVATE TO YOUR ACCOUNT</span>}
        </div>
        {error ? <div className="history-empty-state" role="alert">Could not load your history. Confirm the database migration ran successfully, then refresh this page.</div> : analyses.length === 0 ? (
          <div className="history-empty-state">No saved comparisons yet. Go to Analyze and run a comparison to add your first report.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="history-table">
              <thead><tr><th scope="col">ROLE</th><th scope="col">COMPANY</th><th scope="col">DATE</th><th scope="col">STATUS</th></tr></thead>
              <tbody>{analyses.map((item) => <tr key={item.id}>
                <td><Link className="history-job history-job-link" href={`/reports/${item.id}`}><span className="report-icon"><Icon name="briefcase" size={14} /></span><span>{item.role_title}<small>{item.summary ?? "Saved draft; AI analysis has not been run."}</small></span></Link></td>
                <td>{item.company_name || "Not added"}</td>
                <td>{new Date(item.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</td>
                <td><span className={`report-status ${item.match_score === null ? "partial" : ""}`}>{item.match_score === null ? "Saved draft" : `${item.match_score}% match`}</span></td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
        <div className="history-footer-note">Saved comparisons include the resume and job description you submitted. Delete controls will be added later.</div>
      </section>
      <div className="privacy-note" style={{ marginTop: 16 }}><Icon name="shield" size={15} />Row-level security keeps each account’s saved drafts separate.</div>
    </AppShell>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { requireUser } from "@/lib/auth/require-user";
import type { EvidencePoint } from "@/lib/ai/analyze-resume";
import { createClient } from "@/lib/supabase/server";

type SavedReport = {
  id: string;
  role_title: string;
  company_name: string | null;
  created_at: string;
  match_score: number | null;
  summary: string | null;
  strengths: EvidencePoint[] | null;
  skill_gaps: EvidencePoint[] | null;
  recommendations: string[] | null;
};

function isEvidencePoint(value: unknown): value is EvidencePoint {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    "skill" in value &&
    typeof value.skill === "string" &&
    "evidence" in value &&
    typeof value.evidence === "string"
  );
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();

  const user = await requireUser(`/reports/${id}`);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resume_analyses")
    .select("id, role_title, company_name, created_at, match_score, summary, strengths, skill_gaps, recommendations")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Could not load saved report:", error.message, error.code);
    }
    return (
      <AppShell active="history" userEmail={user.email}>
        <div className="panel history-empty-state" role="alert">
          This report could not be loaded. Return to History and try again.
        </div>
        <Link className="button button-outline" href="/history">Back to history</Link>
      </AppShell>
    );
  }

  if (!data) notFound();
  const report = data as unknown as SavedReport;
  const strengths = Array.isArray(report.strengths) ? report.strengths.filter(isEvidencePoint) : [];
  const skillGaps = Array.isArray(report.skill_gaps) ? report.skill_gaps.filter(isEvidencePoint) : [];
  const recommendations = Array.isArray(report.recommendations)
    ? report.recommendations.filter((item): item is string => typeof item === "string")
    : [];

  return (
    <AppShell active="history" userEmail={user.email}>
      <header className="page-heading">
        <div>
          <div className="breadcrumb">Workspace / History / Report</div>
          <h1>Your resume match report.</h1>
          <p>
            {report.role_title}{report.company_name ? ` at ${report.company_name}` : ""} · Saved {new Date(report.created_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}
          </p>
        </div>
        <div className="report-actions">
          <Link className="button button-outline" href="/history">Back to history</Link>
          <Link className="button button-primary" href="/analyze"><Icon name="plus" size={15} /> New analysis</Link>
        </div>
      </header>

      {report.match_score === null ? (
        <section className="panel history-empty-state">
          This saved draft does not have an AI report yet. Start a new analysis to compare it with a job description.
        </section>
      ) : (
        <section className="result-section" aria-label="Resume match report">
          <div className="panel-header"><h2>Analysis report</h2><span className="sample-chip">SAVED TO HISTORY</span></div>
          <article className="result-card">
            <div className="result-summary">
              <span className="result-summary-icon"><Icon name="sparkles" size={17} /></span>
              <div>
                <h3>{report.role_title}{report.company_name ? ` · ${report.company_name}` : ""}</h3>
                <p>{report.summary || "No summary was included in this report."}</p>
              </div>
              <div className="analysis-score" aria-label={`Evidence match score ${report.match_score} out of 100`}>
                <strong>{report.match_score}</strong><span>Evidence match</span>
              </div>
            </div>

            <div className="result-columns">
              <div>
                <h4><Icon name="check" size={14} />What looks strong</h4>
                {strengths.length ? strengths.map((item, index) => (
                  <div className="result-item" key={`${item.skill}-${index}`}>
                    <strong>{item.skill}</strong><p>{item.evidence}</p>
                  </div>
                )) : <p className="result-empty">The report found no clear strengths to list.</p>}
              </div>
              <div>
                <h4><Icon name="search" size={14} />Gaps to address</h4>
                {skillGaps.length ? skillGaps.map((item, index) => (
                  <div className="result-item" key={`${item.skill}-${index}`}>
                    <strong>{item.skill}</strong><p>{item.evidence}</p>
                  </div>
                )) : <p className="result-empty">The resume appears to show evidence for the listed requirements.</p>}
              </div>
            </div>

            <div className="result-suggestion">
              <Icon name="sparkles" size={14} />
              <div>
                <strong>What to improve next</strong>
                {recommendations.length ? (
                  <ul>{recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
                ) : <p className="result-empty">No additional recommendations were included.</p>}
              </div>
            </div>
            <p className="result-disclaimer">This score reflects evidence written in the resume. It is not a prediction of an interview or job offer. Review every suggestion and keep your application truthful.</p>
          </article>
        </section>
      )}
    </AppShell>
  );
}

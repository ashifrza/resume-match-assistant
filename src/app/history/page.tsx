import { AppShell } from "@/components/app-shell";
import { Icon } from "@/components/icon";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { HistoryResults } from "@/components/history-results";
import { redirect } from "next/navigation";
import { getAnalysisUsage } from "@/lib/usage/analysis-quota";

type AnalysisHistoryRow = {
  id: string;
  role_title: string;
  company_name: string | null;
  created_at: string;
  match_score: number | null;
  summary: string | null;
};

type HistorySearchParams = Promise<{
  delete?: string | string[];
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
}>;

const pageSize = 20;

function quotePostgrestTerm(value: string) {
  const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `"%${escaped}%"`;
}

export const metadata = { title: "Report history" };

export default async function HistoryPage({ searchParams }: { searchParams: HistorySearchParams }) {
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const status = params.status === "analyzed" || params.status === "draft" ? params.status : "all";
  const rawPage = typeof params.page === "string" ? Number.parseInt(params.page, 10) : 1;
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 100_000) : 1;
  const [user, usage, historyResult] = await Promise.all([
    requireUser("/history"),
    getAnalysisUsage(),
    (async () => {
      const supabase = await createClient();
      let historyQuery = supabase
        .from("resume_analyses")
        .select("id, role_title, company_name, created_at, match_score, summary", { count: "exact" })
        .order("created_at", { ascending: false });
      if (query) {
        const term = quotePostgrestTerm(query);
        historyQuery = historyQuery.or(`role_title.ilike.${term},company_name.ilike.${term}`);
      }
      if (status === "analyzed") historyQuery = historyQuery.not("match_score", "is", null);
      if (status === "draft") historyQuery = historyQuery.is("match_score", null);
      return historyQuery.range((page - 1) * pageSize, page * pageSize - 1);
    })(),
  ]);
  const { data, error, count } = historyResult;
  const analyses = (data ?? []) as AnalysisHistoryRow[];
  const totalCount = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  if (!error && page > pageCount) {
    const correctedParams = new URLSearchParams();
    if (query) correctedParams.set("q", query);
    if (status !== "all") correctedParams.set("status", status);
    correctedParams.set("page", String(pageCount));
    redirect(`/history?${correctedParams.toString()}`);
  }
  const deleteState = typeof params.delete === "string" ? params.delete : "";
  const deleteMessages: Record<string, { text: string; isError: boolean }> = {
    deleted: { text: "Saved comparison and its resume and job description were deleted. The monthly analysis quota is unchanged.", isError: false },
    failed: { text: "We could not delete that comparison. Refresh and try again.", isError: true },
    "not-found": { text: "That saved comparison was not found in your account.", isError: true },
  };

  if (error && process.env.NODE_ENV !== "production") {
    console.error("Could not load saved analyses:", error.message, error.code);
  }

  return (
    <AppShell active="history" userEmail={user.email} usage={usage}>
      <header className="page-heading">
        <div><div className="breadcrumb">Workspace / History</div><h1>Your comparison history.</h1><p>Your saved reports and drafts belong to your Supabase account.</p></div>
        <a className="button button-outline history-export-button" href="/api/history/export" download><Icon name="file" size={15} />Export my data</a>
      </header>
      <section className="panel">
        {deleteMessages[deleteState] && <p className={`history-delete-message ${deleteMessages[deleteState].isError ? "error" : "success"}`} role={deleteMessages[deleteState].isError ? "alert" : "status"}>{deleteMessages[deleteState].text}</p>}
        {error ? <div className="history-empty-state" role="alert">Could not load your history. Confirm the database migration ran successfully, then refresh this page.</div> : (
          <HistoryResults analyses={analyses} totalCount={totalCount} page={page} pageCount={pageCount} query={query} status={status} />
        )}
        <div className="history-footer-note">Deleting a comparison permanently removes its saved resume and job description. It does not restore a monthly AI request.</div>
      </section>
      <div className="privacy-note" style={{ marginTop: 16 }}><Icon name="shield" size={15} />The export includes report results, resume text, and job descriptions. It is a private file; store or share it carefully.</div>
    </AppShell>
  );
}

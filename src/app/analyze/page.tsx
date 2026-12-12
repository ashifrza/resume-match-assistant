import { AppShell } from "@/components/app-shell";
import { AnalysisForm } from "@/components/analysis-form";
import { requireUser } from "@/lib/auth/require-user";
import { getAnalysisUsage } from "@/lib/usage/analysis-quota";
import { createClient } from "@/lib/supabase/server";
import type { ReusableAnalysis } from "@/components/analysis-form";

type AnalyzeSearchParams = Promise<{ from?: string | string[] }>;

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const metadata = { title: "New analysis" };

export default async function AnalyzePage({ searchParams }: { searchParams: AnalyzeSearchParams }) {
  const params = await searchParams;
  const sourceId = typeof params.from === "string" && uuidPattern.test(params.from) ? params.from : null;
  const [user, usage, sourceResult] = await Promise.all([
    requireUser("/analyze"),
    getAnalysisUsage(),
    sourceId
      ? (async () => {
        const supabase = await createClient();
        return supabase
          .from("resume_analyses")
          .select("id, role_title, company_name, resume_text, job_description")
          .eq("id", sourceId)
          .maybeSingle();
      })()
      : Promise.resolve(null),
  ]);
  const initialData: ReusableAnalysis | null = sourceResult?.data ? {
    sourceId: sourceResult.data.id,
    roleTitle: sourceResult.data.role_title,
    companyName: sourceResult.data.company_name,
    resumeText: sourceResult.data.resume_text,
    jobDescription: sourceResult.data.job_description,
  } : null;

  if (sourceResult?.error && process.env.NODE_ENV !== "production") {
    console.error("Could not load saved comparison for re-run:", sourceResult.error.message, sourceResult.error.code);
  }

  return (
    <AppShell active="analyze" userEmail={user.email} usage={usage}>
      <header className="page-heading analysis-intro">
        <div><div className="breadcrumb">Workspace / New analysis</div><h1>Compare a resume with a role.</h1><p>Get evidence-based feedback from AI. The report and the text you submit are saved to your private history.</p></div>
      </header>
      {params.from && !initialData && <p className="history-delete-message error" role="alert">We could not load that saved comparison. Choose another report from History.</p>}
      <AnalysisForm key={initialData?.sourceId ?? "new"} monthlyLimit={usage.limit} initialData={initialData} />
    </AppShell>
  );
}

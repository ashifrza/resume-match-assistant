import { AppShell } from "@/components/app-shell";
import { AnalysisForm } from "@/components/analysis-form";
import { requireUser } from "@/lib/auth/require-user";
import { getAnalysisUsage } from "@/lib/usage/analysis-quota";

export default async function AnalyzePage() {
  const [user, usage] = await Promise.all([
    requireUser("/analyze"),
    getAnalysisUsage(),
  ]);

  return (
    <AppShell active="analyze" userEmail={user.email} usage={usage}>
      <header className="page-heading analysis-intro">
        <div><div className="breadcrumb">Workspace / New analysis</div><h1>Compare a resume with a role.</h1><p>Get evidence-based feedback from AI. The report and the text you submit are saved to your private history.</p></div>
      </header>
      <AnalysisForm monthlyLimit={usage.limit} />
    </AppShell>
  );
}

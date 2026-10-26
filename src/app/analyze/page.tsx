import { AppShell } from "@/components/app-shell";
import { AnalysisForm } from "@/components/analysis-form";
import { requireUser } from "@/lib/auth/require-user";

export default async function AnalyzePage() {
  const user = await requireUser("/analyze");

  return (
    <AppShell active="analyze" userEmail={user.email}>
      <header className="page-heading analysis-intro">
        <div><div className="breadcrumb">Workspace / New analysis</div><h1>Compare a resume with a role.</h1><p>Start with sample text, then replace it with your own while exploring this prototype.</p></div>
      </header>
      <AnalysisForm />
    </AppShell>
  );
}

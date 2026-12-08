import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const pageSize = 500;

export async function GET() {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (claimsError || typeof userId !== "string") {
    return Response.json({ error: "Sign in to export your saved data." }, { status: 401 });
  }

  const reports: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("resume_analyses")
      .select("id, source_analysis_id, role_title, company_name, created_at, match_score, summary, resume_text, job_description, strengths, skill_gaps, recommendations")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("Could not export saved reports:", error.message, error.code);
      }
      return Response.json({ error: "Your saved reports could not be exported. Try again later." }, { status: 500 });
    }

    reports.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  const exportData = {
    format: "matchwise-account-export-v1",
    exported_at: new Date().toISOString(),
    reports,
  };
  const date = new Date().toISOString().slice(0, 10);

  return new Response(JSON.stringify(exportData, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="matchwise-data-export-${date}.json"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

"use server";

import { revalidatePath } from "next/cache";
import { rewriteResumeWithGemini } from "@/lib/ai/analyze-resume";
import type { RewriteEdit } from "@/lib/ai/rewrite-edits";
import { recordFailure } from "@/lib/monitoring";
import { limitAccount } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

type RewriteResult =
  | { status: "ready"; resume: string; edits: RewriteEdit[] }
  | { status: "error"; message: string };

const unavailable = "This report is unavailable. Open a completed report from your History.";

export async function rewriteResumeAction(reportId: string): Promise<RewriteResult> {
  if (typeof reportId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reportId)) {
    return { status: "error", message: unavailable };
  }

  let stage: "reports.read" | "quota.rewrite" | "gemini.rewrite" = "reports.read";
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    const userId = data?.claims?.sub;
    if (error || !userId) return { status: "error", message: "Sign in again to rewrite your resume." };

    const { data: report, error: readError } = await supabase
      .from("resume_analyses")
      .select("role_title, company_name, resume_text, job_description, match_score")
      .eq("id", reportId)
      .eq("user_id", userId)
      .maybeSingle();
    if (readError) recordFailure("reports.read");
    if (!report || readError || report.match_score === null ||
        ![report.resume_text, report.job_description].every(
          text => typeof text === "string" && text.trim().length >= 40 && text.length <= 12000
        )) {
      return { status: "error", message: unavailable };
    }
    if (!process.env.GEMINI_API_KEY?.trim()) {
      recordFailure("gemini.config");
      return { status: "error", message: "Rewriting is unavailable right now. No request was used." };
    }
    const limited = await limitAccount("gemini", userId);
    if (limited) return { status: "error", message: limited.message };

    stage = "quota.rewrite";
    const { data: rows, error: quotaError } = await supabase.rpc("consume_analysis_quota");
    const quota = rows?.[0];
    if (quotaError || typeof quota?.allowed !== "boolean") {
      recordFailure(stage);
      return { status: "error", message: "We couldn't check your monthly allowance. Please try again later." };
    }
    revalidatePath(`/reports/${reportId}`);
    if (!quota.allowed) {
      return { status: "error", message: "You’ve used all your Gemini requests this month." };
    }

    stage = "gemini.rewrite";
    const edits = await rewriteResumeWithGemini({
      roleTitle: report.role_title,
      companyName: report.company_name ?? "",
      resumeText: report.resume_text,
      jobDescription: report.job_description,
    });
    if (!edits.length) {
      return { status: "error", message: "No wording changes passed the checks against your resume. Your original is unchanged. This used one request." };
    }
    return { status: "ready", resume: report.resume_text, edits };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const status = reason === "GEMINI_RATE_LIMIT" ? 429 : Number(/^GEMINI_HTTP_(\d{3})$/.exec(reason)?.[1]);
    recordFailure(reason === "GEMINI_API_KEY_REJECTED" ? "gemini.config" : stage, status);
    return {
      status: "error",
      message: stage === "gemini.rewrite"
        ? "Gemini couldn't finish the rewrite. This used one request. Your original is unchanged."
        : "We couldn't start the rewrite. Refresh this report and try again.",
    };
  }
}

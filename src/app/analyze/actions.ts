"use server";

import { recordFailure } from "@/lib/monitoring";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { analyzeResumeWithGemini, type ResumeAnalysis } from "@/lib/ai/analyze-resume";
import { createClient } from "@/lib/supabase/server";
import { limitAccount } from "@/lib/security/rate-limit";
import { FREE_MONTHLY_ANALYSIS_LIMIT } from "@/lib/usage/analysis-quota";

export type AnalyzeResumeState = {
  status: "idle" | "success" | "error";
  message: string;
  analysis: ResumeAnalysis | null;
  saved: boolean;
  resultFor: { roleTitle: string; companyName: string } | null;
};

function getText(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function getPublicErrorMessage(error: unknown) {
  if (!(error instanceof Error)) return "The analysis could not be completed. Please try again.";

  const httpStatus = /^GEMINI_HTTP_(\d{3})$/.exec(error.message)?.[1];
  if (httpStatus) {
    const status = Number(httpStatus);
    if (status === 400) {
      return "Gemini rejected the request format. Check the model and structured-output settings.";
    }
    if (status === 404) {
      return "Gemini could not find the model. Check that GEMINI_MODEL is gemini-3.5-flash-lite and restart the server.";
    }
    if (status >= 500) {
      return "Google Gemini is temporarily unavailable. Wait a little and try again.";
    }
    return `Gemini returned HTTP ${status}. Check your model and project access.`;
  }

  switch (error.message) {
    case "GEMINI_API_KEY_MISSING":
      return "Add GEMINI_API_KEY to .env.local, then restart the development server.";
    case "GEMINI_API_KEY_REJECTED":
      return "Gemini did not accept the key or this project lacks API access. Check the key and project in Google AI Studio.";
    case "GEMINI_RATE_LIMIT":
      return "Gemini reached a usage limit. Check your AI Studio usage limits, then try again later.";
    case "GEMINI_NO_ANALYSIS":
    case "GEMINI_INVALID_ANALYSIS":
      return "The AI did not return a usable report. Try again with clearer resume and job text.";
    default:
      return "The analysis could not be completed. Check your connection and try again.";
  }
}

export async function analyzeResumeAction(
  _previousState: AnalyzeResumeState,
  formData: FormData,
): Promise<AnalyzeResumeState> {
  const roleTitle = getText(formData, "roleTitle");
  const companyName = getText(formData, "companyName");
  const resumeText = getText(formData, "resumeText");
  const jobDescription = getText(formData, "jobDescription");
  const sourceAnalysisId = getText(formData, "sourceAnalysisId");

  if (!roleTitle || roleTitle.length > 120 || companyName.length > 160) {
    return {
      status: "error",
      message: "Add a role title and keep the company name under 160 characters.",
      analysis: null,
      saved: false,
      resultFor: null,
    };
  }
  if (resumeText.length < 40 || resumeText.length > 12000 || jobDescription.length < 40 || jobDescription.length > 12000) {
    return {
      status: "error",
      message: "Resume and job description must each contain 40–12,000 characters.",
      analysis: null,
      saved: false,
      resultFor: null,
    };
  }

  let reportPath: string | null = null;
  let stage: "analysis.failed" | "gemini.analysis" | "reports.save" = "analysis.failed";

  try {
    const supabase = await createClient();
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    const userId = claimsData?.claims?.sub;
    if (claimsError || typeof userId !== "string") {
      return {
        status: "error",
        message: "Your session expired. Sign in again, then retry.",
        analysis: null,
        saved: false,
        resultFor: null,
      };
    }

    const limited = await limitAccount("gemini", userId);
    if (limited) {
      return { status: "error", message: limited.message, analysis: null, saved: false, resultFor: null };
    }

    if (sourceAnalysisId) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sourceAnalysisId);
      const { data: sourceReport, error: sourceError } = isUuid
        ? await supabase.from("resume_analyses").select("id").eq("id", sourceAnalysisId).eq("user_id", userId).maybeSingle()
        : { data: null, error: null };
      if (sourceError || !sourceReport) {
        if (sourceError) recordFailure("reports.source");
        return {
          status: "error",
          message: "The source report could not be verified. Open it from your History and try again.",
          analysis: null,
          saved: false,
          resultFor: null,
        };
      }
    }

    if (!process.env.GEMINI_API_KEY?.trim()) {
      recordFailure("gemini.config");
      return {
        status: "error",
        message: getPublicErrorMessage(new Error("GEMINI_API_KEY_MISSING")),
        analysis: null,
        saved: false,
        resultFor: null,
      };
    }

    const { data: quotaData, error: quotaError } = await supabase.rpc("consume_analysis_quota");
    const quota = Array.isArray(quotaData) ? quotaData[0] : null;
    if (quotaError || !quota || typeof quota.allowed !== "boolean") {
      recordFailure("quota.analysis");
      return {
        status: "error",
        message: "The monthly usage limit could not be checked. Run the usage-limit SQL migration in Supabase, then try again.",
        analysis: null,
        saved: false,
        resultFor: null,
      };
    }

    revalidatePath("/analyze");
    revalidatePath("/dashboard");

    if (!quota.allowed) {
      const quotaLimit = typeof quota.quota_limit === "number" && quota.quota_limit > 0
        ? quota.quota_limit
        : FREE_MONTHLY_ANALYSIS_LIMIT;
      const resetDate = typeof quota.resets_at === "string"
        ? new Date(quota.resets_at).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })
        : "the start of next month";
      return {
        status: "error",
        message: `You have used all ${quotaLimit} Gemini requests for this month. Your limit resets ${resetDate}.`,
        analysis: null,
        saved: false,
        resultFor: null,
      };
    }

    stage = "gemini.analysis";
    const analysis = await analyzeResumeWithGemini({ roleTitle, companyName, resumeText, jobDescription });
    stage = "reports.save";
    const { data: savedReport, error: saveError } = await supabase
      .from("resume_analyses")
      .insert({
        user_id: userId,
        source_analysis_id: sourceAnalysisId || null,
        role_title: roleTitle,
        company_name: companyName || null,
        resume_text: resumeText,
        job_description: jobDescription,
        match_score: analysis.match_score,
        summary: analysis.summary,
        strengths: analysis.strengths,
        skill_gaps: analysis.skill_gaps,
        recommendations: analysis.recommendations,
      })
      .select("id")
      .single();

    if (saveError || !savedReport) {
      recordFailure("reports.save");
      return {
        status: "error",
        message: "The AI report is ready, but Supabase could not save it. Check your database setup; this request may still count toward API usage.",
        analysis,
        saved: false,
        resultFor: { roleTitle, companyName },
      };
    }

    revalidatePath("/history");
    reportPath = `/reports/${savedReport.id}`;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const status = reason === "GEMINI_RATE_LIMIT" ? 429 : Number(/^GEMINI_HTTP_(\d{3})$/.exec(reason)?.[1]);
    recordFailure(reason === "GEMINI_API_KEY_REJECTED" ? "gemini.config" : stage, status);
    return {
      status: "error",
      message: getPublicErrorMessage(error),
      analysis: null,
      saved: false,
      resultFor: null,
    };
  }

  if (reportPath) redirect(reportPath);
  return {
    status: "error",
    message: "The report was created but could not be opened. Go to History to find it.",
    analysis: null,
    saved: false,
    resultFor: null,
  };
}

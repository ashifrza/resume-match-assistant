import { createClient } from "@/lib/supabase/server";

export const FREE_MONTHLY_ANALYSIS_LIMIT = 5;
export const PRO_MONTHLY_ANALYSIS_LIMIT = 50;

export type AnalysisUsage = {
  used: number;
  limit: number;
  resetsAt: string | null;
  available: boolean;
};

const unavailableUsage: AnalysisUsage = {
  used: 0,
  limit: FREE_MONTHLY_ANALYSIS_LIMIT,
  resetsAt: null,
  available: false,
};

export async function getAnalysisUsage(): Promise<AnalysisUsage> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_analysis_usage");
  const row = Array.isArray(data) ? data[0] : null;

  if (
    error ||
    !row ||
    typeof row.analyses_used !== "number" ||
    typeof row.quota_limit !== "number"
  ) {
    if (error && process.env.NODE_ENV !== "production") {
      console.error("Could not load monthly analysis usage:", error.message, error.code);
    }
    return unavailableUsage;
  }

  return {
    used: Math.max(0, row.analyses_used),
    limit: Math.max(1, row.quota_limit),
    resetsAt: typeof row.resets_at === "string" ? row.resets_at : null,
    available: true,
  };
}

export function formatQuotaReset(resetsAt: string | null) {
  if (!resetsAt) return "Resets monthly";
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return "Resets monthly";
  return `Resets ${date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`;
}

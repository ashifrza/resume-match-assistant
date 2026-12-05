"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function deleteReportAction(formData: FormData) {
  const user = await requireUser("/history");
  const reportId = formData.get("reportId");
  if (typeof reportId !== "string" || !uuidPattern.test(reportId)) {
    redirect("/history?delete=not-found");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resume_analyses")
    .delete()
    .eq("id", reportId)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Could not delete saved report:", error.message, error.code);
    }
    redirect("/history?delete=failed");
  }
  if (!data) redirect("/history?delete=not-found");

  revalidatePath("/history");
  revalidatePath(`/reports/${reportId}`);
  redirect("/history?delete=deleted");
}

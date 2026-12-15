import assert from "node:assert/strict";
import { join } from "node:path";

// Exercise the normal report action once. Use only synthetic text and the
// disposable account from the local runner, never a user's saved report.
export async function testLiveRewrite({ page, origin, client, user }) {
  const resume = [
    "Backend Developer Intern",
    "Experience",
    "• I was responsible for developing 3 REST APIs using Node.js and Express.",
    "• I also helped the team test authentication flows for the internal dashboard.",
    "• I was responsible for writing SQL queries for weekly sales reports.",
    "• I worked on a prototype for tracking orders in PostgreSQL.",
    "Personal project",
    "• I was building a small inventory dashboard using React.",
  ].join("\n");
  const { data, error } = await client.from("resume_analyses").insert({
    user_id: user.id, role_title: "Backend Developer", company_name: "Example Retail",
    resume_text: resume, match_score: 68, summary: "Synthetic report for wording review.",
    job_description: "Build REST APIs with Node.js and Express, test authentication, write SQL queries and deploy services to AWS using Kubernetes.",
    strengths: [], skill_gaps: [], recommendations: [],
  }).select("id").single();
  if (error) throw error;
  await page.goto(origin + "/reports/" + data.id);
  const panel = page.getByRole("region", { name: "AI resume rewrite" });
  await panel.getByRole("button", { name: "Rewrite resume" }).click();
  const preview = panel.getByLabel("Your resume preview");
  const alert = panel.getByRole("alert");
  await preview.or(alert).waitFor({ timeout: 80000 });
  if (await alert.isVisible()) assert.fail("Rewrite failed: " + await alert.innerText());
  assert.equal(await preview.inputValue(), resume, "Edits were applied without consent");
  const toggles = panel.getByRole("checkbox");
  const count = await toggles.count();
  assert.ok(count >= 1 && count <= 6, "Expected one to six usable suggestions");
  for (const toggle of await toggles.all()) await toggle.check();
  const text = await preview.inputValue();
  assert.notEqual(text, resume, "No visible wording changes");
  assert.doesNotMatch(text, /\b(AWS|Kubernetes|deployed|led|managed)\b/i, "Invented skill or responsibility");
  assert.deepEqual(text.match(/\d+/g), ["3"], "Changed a quantity");
  assert.match(text, /\bbuilding\b[^\n]*\bReact\b/i, "An ongoing project must not become a completed one");
  for (const term of ["REST", "Node.js", "Express", "helped", "authentication", "SQL", "prototype", "PostgreSQL", "React"]) {
    assert.ok(text.toLowerCase().includes(term.toLowerCase()), "Lost evidence or scope: " + term);
  }
  const usage = await client.rpc("get_analysis_usage");
  if (usage.error) throw usage.error;
  assert.equal(usage.data[0].analyses_used, 1, "Expected exactly one request");
  const saved = await client.from("resume_analyses").select("resume_text,match_score").eq("id", data.id).single();
  if (saved.error) throw saved.error;
  assert.ok(saved.data.resume_text === resume && saved.data.match_score === 68, "Original report changed");
  console.log("Verified suggestions:", count, "Original characters:", resume.length, "Revised:", text.length);
  if (process.env.E2E_SCREENSHOTS) {
    await panel.screenshot({ path: join(process.env.E2E_SCREENSHOTS, "rewrite-live.png") });
  }
}

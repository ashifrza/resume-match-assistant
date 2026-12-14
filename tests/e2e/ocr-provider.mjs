import { createHash } from "node:crypto";

// Preloaded only by the isolated --ocr and --journey test servers.
const originalFetch = globalThis.fetch;
let calls = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "generativelanguage.googleapis.com") return originalFetch(input, init);
  calls++;
  const payload = await new Request(input, init).json();
  const prompt = payload.contents[0].parts[0].text;
  if (prompt && !payload.contents[0].parts[0].inline_data) {
    const { resume, job_description } = JSON.parse(prompt);
    if (!resume || !job_description || calls > 2) return new Response(null, { status: 400 });
    const revised = resume.includes("Power BI");
    const text = JSON.stringify({
      match_score: revised ? 86 : 76,
      summary: "The resume describes SQL reporting and data validation for retail operations.",
      strengths: [{ skill: "SQL", evidence: "Created weekly sales reports." }],
      skill_gaps: revised ? [] : [{ skill: "Dashboards", evidence: "No dashboard example is listed." }],
      recommendations: ["Describe the decisions that a weekly report helped the team make."],
    });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  }
  if (calls > 1) return new Response(null, { status: 503 });
  const file = payload.contents[0].parts[0].inline_data;
  if (file.mime_type !== "application/pdf") return new Response(null, { status: 400 });
  const digest = createHash("sha256").update(Buffer.from(file.data, "base64")).digest("hex");
  const text = "Synthetic resume transcription " + digest;
  return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
};

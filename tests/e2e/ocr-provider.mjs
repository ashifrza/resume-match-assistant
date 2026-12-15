import { createHash } from "node:crypto";

// Preloaded only by the isolated --ocr and --journey test servers.
const originalFetch = globalThis.fetch;
let calls = 0;
let rewrites = 0;
let letters = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "generativelanguage.googleapis.com") return originalFetch(input, init);
  const payload = await new Request(input, init).json();
  const prompt = payload.contents[0].parts[0].text;
  if (payload.generationConfig?.responseFormat?.text?.schema?.properties?.paragraphs) {
    const { role, company, resume, job_description } = JSON.parse(prompt);
    if (role !== "Product Analyst" || company !== "Example Retail" || !job_description.includes("dashboards") ||
        !resume.includes("weekly SQL sales reports")) return new Response(null, { status: 400 });
    const text = JSON.stringify({ paragraphs: [
      { evidence: resume, text: "I created 350 reports for a retail team." },
      ...(++letters === 1 ? [
        { evidence: resume, text: "I created weekly SQL sales reports for a retail team. I also used Excel to validate order data, a useful check when preparing reports for operations." },
      ] : []),
    ] });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  }
  if (payload.generationConfig?.responseFormat?.text?.schema?.properties?.edits) {
    const { role, resume, job_description } = JSON.parse(prompt);
    if (++rewrites > 1 || role !== "Product Analyst" || !job_description.includes("dashboards") ||
        !resume.includes("weekly SQL sales reports")) return new Response(null, { status: 400 });
    const text = JSON.stringify({ edits: [
      { original: resume, replacement: "Sample Analyst created dashboards with Python.", reason: "Unsupported skill" },
      { original: resume, replacement: "Sample Analyst used Excel to validate order data and created weekly SQL sales reports for a retail team.",
        reason: "Put data validation first for this role." },
    ] });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  }
  calls++;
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

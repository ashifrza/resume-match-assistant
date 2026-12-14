import { createHash } from "node:crypto";

// Loaded only in the --ocr test server. Exercise the real upload handler,
// including quota reservation, without sending any file to Google.
const originalFetch = globalThis.fetch;
let calls = 0;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "generativelanguage.googleapis.com") return originalFetch(input, init);
  calls++;
  if (calls > 1) return new Response(null, { status: 503 });
  const payload = await new Request(input, init).json();
  const file = payload.contents[0].parts[0].inline_data;
  if (file.mime_type !== "application/pdf") return new Response(null, { status: 400 });
  const digest = createHash("sha256").update(Buffer.from(file.data, "base64")).digest("hex");
  const text = "Synthetic resume transcription " + digest;
  return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
};

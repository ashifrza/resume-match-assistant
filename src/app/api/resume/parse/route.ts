import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MAX_RESUME_CHARACTERS = 12_000;
const MAX_PDF_PAGES = 10;

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

function cleanExtractedText(value: string) {
  return value.replace(/\0/g, "").replace(/\r\n?/g, "\n").trim();
}

async function extractPdfText(bytes: Uint8Array) {
  const header = new TextDecoder("latin1").decode(bytes.subarray(0, 1024));
  if (!header.includes("%PDF-")) throw new Error("INVALID_PDF");

  const pdf = await getDocumentProxy(bytes);
  try {
    if (pdf.numPages > MAX_PDF_PAGES) throw new Error("PDF_TOO_MANY_PAGES");
    const result = await extractText(pdf, { mergePages: true });
    return result.text;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

async function extractResumeText(file: File) {
  const filename = file.name.toLowerCase();
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (filename.endsWith(".pdf")) return extractPdfText(bytes);
  if (filename.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return result.value;
  }
  if (filename.endsWith(".txt")) {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  throw new Error("UNSUPPORTED_FILE_TYPE");
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || typeof claimsData?.claims?.sub !== "string") {
    return jsonError("Sign in before uploading a resume.", 401);
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_FILE_BYTES + 64 * 1024) {
    return jsonError("This file is too large. Choose a file under 4 MB.", 413);
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return jsonError("The upload could not be read. Try selecting the file again.", 400);
  }

  if (!(file instanceof File)) return jsonError("Choose a PDF, DOCX, or TXT resume file.", 400);
  if (file.size === 0) return jsonError("That file is empty. Choose a different resume file.", 400);
  if (file.size > MAX_FILE_BYTES) return jsonError("This file is too large. Choose a file under 4 MB.", 413);

  const filename = file.name.toLowerCase();
  if (!filename.endsWith(".pdf") && !filename.endsWith(".docx") && !filename.endsWith(".txt")) {
    return jsonError("Choose a PDF, DOCX, or TXT resume file.", 415);
  }

  try {
    const extractedText = cleanExtractedText(await extractResumeText(file));
    if (extractedText.length < 40) {
      return jsonError("We could not find enough readable text. This may be a scanned PDF; paste its text or use a text-based file.", 422);
    }
    if (extractedText.length > MAX_RESUME_CHARACTERS) {
      return jsonError("This resume has more than 12,000 characters. Shorten the file or paste a shorter version.", 422);
    }

    return Response.json({ text: extractedText });
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.error("Resume file extraction failed:", error instanceof Error ? error.message : "unknown error");
    }

    if (error instanceof Error && error.message === "PDF_TOO_MANY_PAGES") {
      return jsonError(`This PDF has more than ${MAX_PDF_PAGES} pages. Choose a shorter resume file.`, 422);
    }
    if (error instanceof Error && error.message === "INVALID_PDF") {
      return jsonError("That file does not appear to be a valid PDF. Check the file and try again.", 422);
    }
    if (error instanceof Error && error.message === "UNSUPPORTED_FILE_TYPE") {
      return jsonError("Choose a PDF, DOCX, or TXT resume file.", 415);
    }

    return jsonError("We could not read this file. Try a text-based PDF, DOCX, or TXT file instead.", 422);
  }
}

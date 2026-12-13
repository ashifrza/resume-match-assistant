import assert from "node:assert/strict";
import JSZip from "jszip";
import { extractText, getDocumentProxy } from "unpdf";

const resume = "Sample Analyst created weekly SQL sales reports and used Excel to validate order data for a retail team.";
const job = "A product analyst should write SQL reports, validate data, and build dashboards for the operations team.";
const role = "Product Analyst";

async function uploadSamples(page) {
  const temp = await page.context().newPage();
  await temp.setContent("<p>" + resume + "</p>");
  const pdf = await temp.pdf({ format: "A4" });
  await temp.close();
  const doc = new JSZip();
  doc.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' + resume + "</w:t></w:r></w:p></w:body></w:document>");
  doc.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  const docx = await doc.generateAsync({ type: "nodebuffer" });
  for (const [extension, mimeType, buffer, expected] of [
    ["csv", "text/csv", Buffer.from(resume), 415],
    ["txt", "text/plain", Buffer.alloc(0), 400],
    ["txt", "text/plain", Buffer.alloc(4194305, 65), 413],
    ["pdf", "application/pdf", pdf, 200],
    ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", docx, 200],
    ["txt", "text/plain", Buffer.from(resume), 200],
  ]) {
    const pending = page.waitForResponse(r => r.url().endsWith("/api/resume/parse"));
    await page.locator("#resume-file").setInputFiles({ name: "sample." + extension, mimeType, buffer });
    const response = await pending;
    assert.equal(response.status(), expected, "Unexpected upload result for " + extension);
    if (expected === 200) {
      const result = await response.json();
      assert.equal(result.usedOcr, false);
      assert.equal(result.text.replace(/\s+/g, " "), resume);
      await page.getByText("Loaded sample." + extension, { exact: false }).waitFor();
      assert.equal((await page.locator("#resume-text").inputValue()).replace(/\s+/g, " "), resume);
    } else {
      await page.locator(".upload-feedback.error").waitFor();
    }
    console.log("PASS upload", extension, buffer.length, "bytes", expected);
  }
}

async function fill(page) {
  await page.locator("#role-title").fill(role);
  await page.locator("#company-name").fill("Example Retail");
  await page.locator("#resume-text").fill(resume);
  await page.locator("#job-text").fill(job);
}

async function submit(page) {
  await page.locator(".form-panel button[type=submit]").click();
  await page.locator(".form-error, .save-feedback, .report-header, .page-heading h1")
    .filter({ hasText: /Your resume match report|Gemini|could not|failed|limit|session expired/i })
    .first().waitFor({ timeout: 85000 });
  if (!new URL(page.url()).pathname.startsWith("/reports/")) {
    const message = (await page.locator(".form-error, .save-feedback").first().innerText()).slice(0,180);
    assert.fail("Analysis failed: " + message);
  }
  return new URL(page.url()).pathname.split("/").at(-1);
}

async function print(page) {
  await page.evaluate(() => { window.print = () => { window.printRequested = true; }; });
  await page.getByRole("button", { name: "Save as PDF" }).click();
  assert.ok(await page.evaluate(() => window.printRequested));
  await page.emulateMedia({ media: "print" });
  try {
    assert.ok(await page.locator(".sidebar").isHidden());
    assert.ok(await page.locator(".mobile-nav").isHidden());
    const file = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const pdf = await getDocumentProxy(new Uint8Array(file));
    try {
      const first = await pdf.getPage(1);
      const size = first.getViewport({ scale: 1 });
      assert.ok(Math.abs(size.width - 595) < 3 && Math.abs(size.height - 842) < 3, "Expected A4 report");
      const { text } = await extractText(pdf, { mergePages: true });
      assert.match(text, /Product Analyst/i);
      assert.doesNotMatch(text, /Sign out|Save as PDF|Back to history/i);
      console.log("PDF pages", pdf.numPages, "bytes", file.length);
    } finally {
      await pdf.destroy();
    }
  } finally {
    await page.emulateMedia({ media: "screen" });
  }
}

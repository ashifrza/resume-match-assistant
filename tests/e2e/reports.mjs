import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { checkLayouts } from "./layouts.mjs";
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
  await page.waitForFunction(() => location.pathname.startsWith("/reports/") ||
    document.querySelector(".form-error, .save-feedback"), null, { timeout: 85000 });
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
      assert.doesNotMatch(text, /Sign out|Save as PDF|Back to history|AI resume rewrite|Your resume preview|AI cover letter|Dear Hiring Team|Draft only marker/i);
      console.log("PDF pages", pdf.numPages, "bytes", file.length);
    } finally {
      await pdf.loadingTask.destroy();
    }
  } finally {
    await page.emulateMedia({ media: "screen" });
  }
}

export async function testReports({ page, origin, client, user, check, filesOnly, journey, singleReport }) {
  const usage = async () => {
    const { data, error } = await client.rpc("get_analysis_usage");
    if (error) throw error;
    return data[0].analyses_used;
  };
  const exported = async () => {
    const response = await page.request.get(origin + "/api/history/export");
    assert.equal(response.status(), 200);
    assert.match(response.headers()["cache-control"], /no-store/);
    const result = await response.json();
    assert.equal(result.format, "matchwise-account-export-v1");
    return result.reports;
  };
  await page.goto(origin + "/analyze");
  await check("Upload and validation without using quota", async () => {
    await uploadSamples(page);
    assert.equal(await usage(), 0);
  });
  if (filesOnly) {
    await check("Upload throttle returns Retry-After without spending quota", async () => {
      // Use small empty requests to exercise admission without parsing another file.
      let response;
      for (let i = 0; i < 11; i++) {
        response = await page.request.post(origin + "/api/resume/parse", { multipart: { sample: "empty" } });
        if (response.status() === 429) break;
        assert.equal(response.status(), 400);
      }
      assert.equal(response.status(), 429);
      const wait = Number(response.headers()["retry-after"]);
      assert.ok(wait > 0 && wait <= 60);
      assert.equal(await usage(), 0);
    });
    // Recheck uploads and print without spending Gemini requests or creating Stripe objects.
    const { data, error } = await client.from("resume_analyses").insert({
      user_id: user.id, role_title: role, resume_text: resume, job_description: job,
      match_score: 76, summary: "Sample report for print verification.",
      strengths: [{ skill: "SQL", evidence: "Weekly sales reports." }],
      skill_gaps: [{ skill: "Dashboards", evidence: "No dashboard work is listed." }],
      recommendations: ["Add a dashboard example if you have one."],
    }).select("id").single();
    if (error) throw error;
    await page.goto(origin + "/reports/" + data.id);
    await check("A4 PDF text, print action and hidden navigation", () => print(page));
    return;
  }
  let original;
  await check("Analysis, report persistence and JSON export", async () => {
    await fill(page);
    original = await submit(page);
    const [record] = await exported();
    assert.equal(record.id, original);
    assert.equal(record.resume_text, resume);
    assert.ok(Number.isInteger(record.match_score) && record.match_score >= 0 && record.match_score <= 100);
    assert.equal(await usage(), 1);
    await page.reload();
    await page.getByRole("heading", { name: "Your resume match report" }).waitFor();
  });
  if (original) {
    await check("A4 PDF text, print action and hidden navigation", () => print(page));
    if (singleReport) {
      await page.goto(origin + "/history");
      await page.locator('a[href="/reports/' + original + '"]').first().waitFor();
      console.log("PASS Hosted report visible in History");
      return;
    }
    await check("Run again, compare scores and link to original", async () => {
      await page.locator('a[href="/analyze?from=' + original + '"]').click();
      await page.locator(".saved-analysis-notice").waitFor();
      assert.equal(await page.locator("#resume-text").inputValue(), resume);
      await page.locator("#resume-text").fill(resume + " Built a weekly dashboard in Power BI.");
      const second = await submit(page);
      assert.notEqual(second, original);
      await page.locator('.report-version-card a[href="/reports/' + original + '"]').waitFor();
      const reports = await exported();
      assert.equal(reports.length, 2);
      assert.equal(reports.find(r => r.id === second).source_analysis_id, original);
      if (journey) {
        assert.equal(reports.find(r => r.id === second).match_score, 86);
        await check("Signed-in layouts", () => checkLayouts(page, origin, second));
      }
      assert.equal(await usage(), 2);
    });
    if (journey) await check("Review, copy and download selected AI edits without modifying History", async () => {
      await page.goto(origin + "/reports/" + original);
      const panel = page.getByRole("region", { name: "AI resume rewrite" });
      await panel.getByText("Uses 1 request · 3 left").waitFor();
      await panel.getByRole("button", { name: "Rewrite resume" }).click();
      const preview = panel.getByLabel("Your resume preview");
      await preview.waitFor();
      assert.equal(await preview.inputValue(), resume);
      // The server-rendered sidebar can arrive just after the client preview.
      await page.locator(".sidebar .quota-count").filter({ hasText: /^3\s*\/\s*5$/ }).waitFor({ timeout: 8000 });
      assert.equal(await panel.getByRole("checkbox").count(), 1);
      const copy = panel.getByRole("button", { name: "Copy resume" });
      assert.ok(await copy.isDisabled());
      const toggle = panel.getByRole("checkbox", { name: "Use change 1" });
      await toggle.check();
      const revised = await preview.inputValue();
      assert.match(revised, /^Sample Analyst used Excel/);
      assert.doesNotMatch(revised, /Python/);
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async value => { window.copied = value; } } });
      });
      await copy.click();
      assert.equal(await page.evaluate(() => window.copied), revised);
      const download = page.waitForEvent("download");
      await panel.getByRole("button", { name: "Download TXT" }).click();
      const file = await download;
      assert.equal(file.suggestedFilename(), "revised-resume.txt");
      assert.equal(await readFile(await file.path(), "utf8"), revised);
      await print(page);
      for (const [width, theme] of [[360, "dark"], [1440, "light"]]) {
        await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
        await page.locator("html." + theme).waitFor();
        assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth));
        if (width === 360) {
          for (const control of [toggle, copy]) {
            await control.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
            await control.click({ trial: true, timeout: 3000 });
          }
        }
        if (process.env.E2E_SCREENSHOTS) {
          // Leave room for both sticky bars when capturing the full card.
          const height = await panel.evaluate(el => el.offsetHeight + 220);
          await page.setViewportSize({ width, height });
          await panel.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
          await panel.screenshot({
            path: join(process.env.E2E_SCREENSHOTS, "rewrite-" + width + "-" + theme + ".png"),
          });
        }
      }
      await toggle.uncheck();
      assert.equal(await preview.inputValue(), resume);
      await page.reload();
      await panel.getByText("Uses 1 request · 2 left").waitFor();
      assert.equal(await preview.count(), 0);
      const reports = await exported();
      assert.equal(reports.length, 2);
      const record = reports.find(r => r.id === original);
      assert.equal(record.resume_text, resume);
      assert.equal(record.match_score, 76);
      assert.equal(await usage(), 3);
    });
    if (journey) await check("Cover letter editing, sources, quota and private exports", async () => {
      await page.goto(origin + "/reports/" + original);
      const panel = page.getByRole("region", { name: "AI cover letter" });
      const generate = panel.getByRole("button", { name: "Draft cover letter" });
      await panel.getByText("Uses 1 request · 2 left").waitFor();
      await generate.click();
      const editor = panel.getByLabel("Your cover letter");
      const initial = await editor.inputValue();
      assert.match(initial, /Product Analyst role at Example Retail/);
      assert.match(initial, /weekly SQL sales reports/);
      assert.doesNotMatch(initial, /350/);
      await panel.locator("summary").click();
      assert.equal(await panel.locator("blockquote").innerText(), resume);
      const copy = panel.getByRole("button", { name: "Copy letter" });
      const save = panel.getByRole("button", { name: "Download TXT" });
      await editor.fill("   ");
      assert.ok(await copy.isDisabled() && await save.isDisabled());
      const revised = initial.replace("[Your name]", "Sample Applicant") + "\nDraft only marker";
      await editor.fill(revised);
      await page.evaluate(() => {
        Object.defineProperty(navigator, "clipboard", { value: { writeText: async value => { window.copied = value; } } });
      });
      await copy.click();
      assert.equal(await page.evaluate(() => window.copied), revised);
      const download = page.waitForEvent("download");
      await save.click();
      const file = await download;
      assert.equal(file.suggestedFilename(), "cover-letter.txt");
      assert.equal(await readFile(await file.path(), "utf8"), revised);
      await print(page);
      const records = await exported();
      assert.equal(records.length, 2);
      assert.equal(records.find(r => r.id === original).resume_text, resume);
      assert.ok(!JSON.stringify(records).includes("Draft only marker"));
      assert.equal(await usage(), 4);
      await page.reload();
      await panel.getByText("Uses 1 request · 1 left").waitFor();
      assert.equal(await editor.count(), 0);
      await generate.click();
      await panel.getByRole("alert").filter({ hasText: /couldn’t match/ }).waitFor();
      assert.equal(await usage(), 5);
      assert.equal(await editor.count(), 0);
    });
  }
  await check("History search, filters, pagination and delete confirmation", async () => {
    const drafts = Array.from({ length: 21 }, (_, i) => ({
      role_title: "Fixture draft " + i, company_name: "Example Archive", user_id: user.id,
      resume_text: resume, job_description: job,
    }));
    const { error } = await client.from("resume_analyses").insert(drafts);
    if (error) throw error;
    await page.goto(origin + "/history");
    await page.getByRole("searchbox").fill("Example Archive");
    await page.locator('select[name="status"]').selectOption("draft");
    await page.getByRole("button", { name: "Apply" }).click();
    await page.waitForURL(url => url.searchParams.get("status") === "draft");
    await page.locator(".history-table tbody tr").nth(19).waitFor();
    await page.locator(".history-pagination a").getByText("Next").click();
    await page.waitForURL(url => url.searchParams.get("page") === "2");
    assert.equal(await page.locator(".history-table tbody tr").count(), 1);
    const remove = page.locator(".history-delete-button");
    const id = await page.locator('input[name="reportId"]').inputValue();
    page.once("dialog", dialog => dialog.dismiss());
    await remove.click();
    assert.ok((await exported()).some(r => r.id === id));
    page.once("dialog", dialog => dialog.accept());
    await remove.click();
    await page.waitForURL("**/history?delete=deleted");
    assert.ok(!(await exported()).some(r => r.id === id));
  });
  await check("Free quota blocks a sixth request before calling Gemini", async () => {
    // Reserve the remaining slots on this disposable account without generating more reports.
    const used = await usage();
    for (let i = used; i < 5; i++) {
      const { data, error } = await client.rpc("consume_analysis_quota");
      if (error) throw error;
      assert.equal(data[0].allowed, true);
    }
    await page.goto(origin + "/analyze");
    await fill(page);
    const submitButton = page.locator(".form-panel button[type=submit]");
    await submitButton.click();
    const exhausted = page.getByText(/used all 5 Gemini requests/);
    const throttled = page.getByText(/Too many requests\. Try again in \d+ seconds?/);
    await exhausted.or(throttled).first().waitFor();
    if (await throttled.isVisible()) {
      // This journey now generates five AI calls. If they fit in one minute,
      // wait out the account limiter before checking the monthly limit too.
      const seconds = Number((await throttled.innerText()).match(/in (\d+) seconds?/)[1]);
      assert.ok(seconds > 0 && seconds <= 60);
      assert.equal(await usage(), 5);
      console.log("PASS Short-term AI limiter. Waiting for the monthly quota check", seconds);
      await new Promise(resolve => setTimeout(resolve, (seconds + 1) * 1000));
      await submitButton.click();
    }
    await exhausted.waitFor();
    assert.equal(await usage(), 5);
    if (journey && original) {
      await page.goto(origin + "/reports/" + original);
      await page.getByText("No requests left this month.").first().waitFor();
      assert.ok(await page.getByRole("button", { name: "Draft cover letter" }).isDisabled());
      assert.ok(await page.getByRole("button", { name: "Rewrite resume" }).isDisabled());
    }
  });
}

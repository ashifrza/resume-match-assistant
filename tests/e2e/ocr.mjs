import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { join } from "node:path";

export async function testOcr({ page, origin, client }) {
  const draft = "Sample analyst with experience in monthly reports and forecasting.";
  const fixture = await page.context().newPage();
  await fixture.setContent('<canvas width="600" height="250"></canvas>');
  await fixture.locator("canvas").evaluate((canvas, text) => {
    const ctx = canvas.getContext("2d");
    ctx.font = "16px sans-serif";
    ctx.fillText(text, 10, 30);
  }, draft);
  const buffer = await fixture.pdf({ format: "A4" });
  await fixture.close();

  const editor = page.locator("#resume-text");
  const dialog = page.getByRole("dialog", { name: "Send this PDF to Gemini?" });
  const cancel = dialog.getByRole("button", { name: "Cancel" });
  const submit = dialog.getByRole("button", { name: "Send PDF to Gemini" });
  const url = origin + "/api/resume/parse";
  let uploads = 0;
  page.on("request", request => {
    if (request.url() === url) uploads++;
  });
  async function usage() {
    const { data, error } = await client.rpc("get_analysis_usage");
    if (error) throw error;
    return data[0].analyses_used;
  }
  async function openScan(name) {
    const response = page.waitForResponse(url);
    await page.locator("#resume-file").setInputFiles({ name, mimeType: "application/pdf", buffer });
    const result = await response;
    assert.equal(result.status(), 200);
    assert.match(result.headers()["cache-control"], /no-store/);
    assert.deepEqual(await result.json(), { needsOcr: true });
    await dialog.waitFor();
    await dialog.getByText(name, { exact: true }).waitFor();
    assert.match(await dialog.innerText(), /entire PDF/);
    assert.match(await dialog.innerText(), /1 monthly request/);
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), true);
    const bounds = await dialog.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(bounds.width <= 512 && bounds.y >= 0 && bounds.y + bounds.height <= viewport.height);
    for (const action of [cancel, submit]) {
      assert.ok(await action.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }), "An OCR action is hidden or covered");
    }
  }
  async function confirm(status) {
    const response = page.waitForResponse(url);
    await submit.click();
    const result = await response;
    assert.equal(result.status(), status);
    assert.match(result.headers()["cache-control"], /no-store/);
    await dialog.waitFor({ state: "hidden" });
  }

  await page.goto(origin + "/analyze");
  await editor.fill(draft);
  for (const [theme, width, height] of [["light", 1440, 960], ["dark", 360, 760]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: theme });
    await page.locator("html." + theme).waitFor();
    await openScan("sample-resume-scan.pdf");
    if (process.env.OCR_SCREENSHOTS) {
      await dialog.screenshot({ path: join(process.env.OCR_SCREENSHOTS, "ocr-" + theme + ".png") });
    }
    if (theme === "light") await cancel.click();
    else await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.id === "resume-text");
    assert.equal(await editor.inputValue(), draft);
    assert.equal(await usage(), 0);
  }
  await openScan("synthetic".repeat(9) + ".pdf");
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await editor.inputValue(), draft);
  assert.equal(await usage(), 0);
  assert.equal(uploads, 3);
  console.log("PASS Cancel, Escape and Close preserve draft and spend no quota");

  await openScan("sample-resume-scan.pdf");
  await confirm(200);
  await page.locator(".upload-feedback.success").waitFor();
  const expected = "Synthetic resume transcription " + createHash("sha256").update(buffer).digest("hex");
  assert.equal(await editor.inputValue(), expected);
  assert.equal(uploads, 5);
  assert.equal(await usage(), 1);
  console.log("PASS One approval sends the exact PDF once and consumes one fixture slot");

  await openScan("another-scan.pdf");
  await confirm(503);
  await page.locator(".upload-feedback.error").waitFor();
  assert.equal(await editor.inputValue(), expected);
  assert.equal(await usage(), 2);
  assert.equal(uploads, 7);
  console.log("PASS Fresh consent for the next file and preserved text after simulated OCR failure");
}

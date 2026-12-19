import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { join } from "node:path";

// Read-only checks for the public site. No auth credentials or AI requests.
const origin = "https://matchwise-preview.vercel.app";
const browser = await chromium.launch({ channel: process.env.E2E_BROWSER || "msedge" });
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.name));
  page.on("console", msg => {
    if (msg.type() === "error") errors.push("console error at " + new URL(page.url()).pathname);
  });
  for (const [width, height] of [[360, 800], [768, 1024], [1440, 960]]) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"]) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const [name, path] of [["home", "/"], ["help", "/help"], ["login", "/login"]]) {
        const result = await page.goto(origin + path);
        assert.equal(result.status(), 200, path);
        assert.equal(new URL(page.url()).pathname, path);
        await page.locator("html." + colorScheme).waitFor();
        await page.locator("h1").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert.ok(overflow <= 1, name + " overflows at " + width + " by " + overflow);
        if (process.env.E2E_SCREENSHOTS) {
          await page.screenshot({ path: join(process.env.E2E_SCREENSHOTS, [name, width, colorScheme].join("-") + ".png") });
        }
      }
      console.log("PASS home, help, sign-in", width, colorScheme);
    }
  }
  await page.goto(origin + "/dashboard");
  await page.waitForURL(origin + "/login?next=%2Fdashboard");
  assert.equal((await page.request.get(origin + "/api/history/export", { maxRedirects: 0 })).status(), 401);
  assert.deepEqual(errors, []);
  console.log("PASS private route guards and browser console");
} finally {
  await browser.close();
}

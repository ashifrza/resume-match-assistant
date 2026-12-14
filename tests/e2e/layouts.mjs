import assert from "node:assert/strict";
import { join } from "node:path";

export async function checkLayouts(page, origin, reportId) {
  const pages = ["dashboard", "analyze", "history", "reports", "billing", "settings"];
  const issues = [];
  let checked = 0;
  try {
    for (const name of pages) {
      const path = name === "reports" ? "/reports/" + reportId : "/" + name;
      await page.goto(origin + path);
      await page.locator("main h1").first().waitFor();
      assert.ok(new URL(page.url()).pathname === path, "Unexpected redirect from " + name);
      if (process.env.E2E_AXE_PATH) await page.addScriptTag({ path: process.env.E2E_AXE_PATH });
      for (const [width, height] of [[360, 800], [820, 1024], [1440, 960], [1920, 1080]]) {
        await page.setViewportSize({ width, height });
        for (const theme of ["light", "dark"]) {
          await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
          await page.locator("html." + theme).waitFor();
          await page.evaluate(async () => {
            await document.fonts.ready;
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            await Promise.allSettled(document.getAnimations()
              .filter(animation => animation instanceof CSSTransition)
              .map(animation => animation.finished));
          });
          const results = await page.evaluate(async runAxe => {
            const issues = [];
            if (document.documentElement.scrollWidth > innerWidth) issues.push("page overflow");
            const sidebar = document.querySelector(".sidebar");
            if (sidebar?.clientWidth && sidebar.scrollWidth > sidebar.clientWidth) {
              issues.push("sidebar overflow");
            }
            if (runAxe) {
              const { violations } = await window.axe.run(document, {
                runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
              });
              for (const violation of violations) {
                // Keep report content and account identifiers out of test logs.
                for (const node of violation.nodes) {
                  const element = document.querySelector(node.target[0]);
                  const classes = element ? Array.from(element.classList).join(".") : "";
                  const colors = node.failureSummary.match(/#[a-f0-9]{6}/gi) ?? [];
                  issues.push([violation.id, element?.tagName, classes, ...colors].join(" "));
                }
              }
            }
            return issues;
          }, Boolean(process.env.E2E_AXE_PATH && (width === 360 || width === 1440)));
          for (const issue of results) issues.push([name, width, theme, issue].join(" "));
          if (process.env.E2E_SCREENSHOTS && width !== 1920) {
            await page.screenshot({ path: join(process.env.E2E_SCREENSHOTS, name + "-" + width + "-" + theme + ".png") });
          }
          checked++;
        }
      }
    }
  } finally {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" });
  }
  console.log("Checked", checked, "signed-in layouts");
  for (const issue of new Set(issues)) console.log("Layout issue", issue);
  assert.equal(issues.length, 0, "Signed-in layout checks failed");
}

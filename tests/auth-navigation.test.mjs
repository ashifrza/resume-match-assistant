import assert from "node:assert/strict";
import test from "node:test";
import { safeNextPath } from "../src/lib/auth/safe-next-path.ts";

test("auth redirects preserve local paths, filters and fragments", () => {
  for (const target of ["/dashboard", "/reports/123", "/history?q=web%20design#latest", "/reset-password"]) {
    assert.equal(safeNextPath(target), target);
  }
});

test("redirect destinations stay local after URL normalization", () => {
  for (const value of [null, [], "", "https://example.org", "//example.org", "/\\example.org",
    "/dir/..//example.org", "/%2e//example.org", "/\n/example.org"]) {
    assert.equal(safeNextPath(value), "/dashboard");
  }
});

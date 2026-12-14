import assert from "node:assert/strict";
import test from "node:test";
import { createWindowStore, limits } from "../src/lib/security/rate-window.ts";

for (const [scope, rule] of Object.entries(limits)) {
  test(scope + " isolates identities and never extends a block on retry", () => {
    const take = createWindowStore();
    for (let i = 0; i < rule.max; i++) assert.equal(take("a", scope, 0), 0);
    assert.equal(take("a", scope, 0), rule.seconds);
    assert.equal(take("b", scope, 0), 0);
    assert.equal(take("a", scope, rule.seconds * 1000 - 1), 1);
    assert.equal(take("a", scope, rule.seconds * 1000), 0);
  });
}

test("analysis and OCR share a rolling window, independent of upload parsing", () => {
  const take = createWindowStore();
  for (const t of [0, 5000, 10000, 15000, 20000]) assert.equal(take("ai-user", "gemini", t), 0);
  assert.equal(take("ai-user", "gemini", 59999), 1);
  assert.equal(take("upload-user", "upload", 59999), 0);
  assert.equal(take("ai-user", "gemini", 60000), 0);
  assert.equal(take("ai-user", "gemini", 60001), 5);
});

test("a full store preserves active counters and reclaims expired entries", () => {
  const take = createWindowStore(1);
  assert.equal(take("a", "recovery", 0), 0);
  assert.ok(take("b", "recovery", 1) > 0);
  assert.equal(take("a", "recovery", 20000), 40);
  assert.equal(take("b", "recovery", 60000), 0);
});

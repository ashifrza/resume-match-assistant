import test from "node:test";
import assert from "node:assert/strict";
import { applyEdits, validateRewrite } from "../src/lib/ai/rewrite-edits.ts";

const first = {
  original: "I was responsible for creating weekly SQL reports.",
  replacement: "Created weekly SQL reports.",
  reason: "Lead with the reporting work.",
};
const second = {
  original: "I also helped prepare 12 monthly project summaries.",
  replacement: "Helped prepare 12 monthly project summaries.",
  reason: "Cut the introductory words.",
};
const source = "Experience\r\n • " + first.original + "\r\n • " + second.original + "\r\n";

test("rewrite only applies selected suggestions and preserves untouched text and spacing", () => {
  const edits = validateRewrite(source, { edits: [second, first] });
  assert.equal(edits.length, 2);
  assert.equal(applyEdits(source, []), source);
  assert.equal(applyEdits(source, [edits[1]]), source.replace(second.original, second.replacement));
  assert.equal(applyEdits(source, edits), source.replace(first.original, first.replacement)
    .replace(second.original, second.replacement));
  assert.throws(() => applyEdits("new " + source, edits), /STALE_REWRITE/);
});

test("new skills, inflated claims, different numbers and contact links are discarded", () => {
  const edits = validateRewrite(source, { edits: [
    { ...first, replacement: "Created weekly SQL and Python reports." },
    { ...second, replacement: "Helped prepare 120 monthly project summaries." },
    { ...second, replacement: "Prepare 12 monthly project summaries." },
    { ...first, reason: "Visit https://example.org" },
    { ...first, replacement: "Created weekly SQL\nreports." },
    first,
  ] });
  assert.deepEqual(edits, [{ ...first, start: source.indexOf(first.original) }]);
});

test("missing, ambiguous, unchanged or overlapping excerpts never overwrite text", () => {
  assert.deepEqual(validateRewrite(source.repeat(2), { edits: [first] }), []);
  const subset = { ...first, original: "creating weekly SQL reports." };
  assert.equal(validateRewrite(source, { edits: [first, subset] }).length, 1);
  assert.deepEqual(validateRewrite(source, { edits: [
    { ...first, original: "reating weekly SQL reports." },
    { ...second, original: "This line isn't in the resume." },
    { ...first, replacement: first.original },
  ] }), []);
});

test("allow irregular past tense but keep scope and negation", () => {
  const original = "I was responsible for building reports using SQL.";
  const replacement = "Built reports using SQL.";
  const edit = { ...first, original, replacement };
  assert.equal(validateRewrite(original, { edits: [edit] }).length, 1);
  for (const text of ["I wasn't building reports using SQL.", "I was only building reports using SQL."]) {
    assert.deepEqual(validateRewrite(text, { edits: [{ ...edit, original: text }] }), []);
  }
});

test("in-progress descriptions cannot turn into claims of completed work", () => {
  for (const prefix of ["I was building", "I am currently building", "Building", "We were still building"]) {
    const original = prefix + " a small inventory dashboard using React.";
    const edit = { ...first, original, replacement: "Built a small inventory dashboard using React." };
    assert.deepEqual(validateRewrite(original, { edits: [edit] }), []);
  }
  const original = "I was building a small inventory dashboard using React.";
  const replacement = "Building a small inventory dashboard using React.";
  assert.equal(validateRewrite(original, { edits: [{ ...first, original, replacement }] }).length, 1);
});

test("reject malformed responses and cap the number of suggestions", () => {
  for (const invalid of [null, "text", {}, { edits: {} }, { edits: Array(7).fill(first) }]) {
    assert.throws(() => validateRewrite(source, invalid), /INVALID_REWRITE/);
  }
  assert.deepEqual(validateRewrite(source, { edits: [null, {}, { original: 1 }] }), []);
});

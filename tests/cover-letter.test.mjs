import test from "node:test";
import assert from "node:assert/strict";
import { prepareCoverLetter } from "../src/lib/ai/cover-letter.ts";

const evidence = "Helped the reporting team validate 12 SQL reports using Excel.";
const source = {
  roleTitle: "Product Analyst", companyName: "Example Retail",
  resumeText: "Experience\n• " + evidence + "\n• Created 20 charts.",
  jobDescription: "Validate reports and build dashboards using SQL, Python and AWS.",
};
const paragraph = {
  evidence,
  text: "I helped the reporting team validate 12 SQL reports using Excel. I would bring that attention to detail to the reporting work on your team.",
};

test("cover letter uses the saved role and company and shows real excerpts only once", () => {
  const result = prepareCoverLetter(source, { paragraphs: [paragraph, paragraph] });
  assert.match(result.letter, /Product Analyst role at Example Retail/);
  assert.equal(result.letter.split(paragraph.text).length, 2);
  assert.deepEqual(result.evidence, [evidence]);
  assert.match(result.letter, /Sincerely,\n\[Your name\]$/);
});

test("missing company and PDF line breaks produce a readable draft", () => {
  const result = prepareCoverLetter({ ...source, companyName: "", resumeText: evidence.replace("12 SQL", "12\nSQL") },
    { paragraphs: [paragraph] });
  assert.match(result.letter, /Product Analyst role\./);
  assert.deepEqual(result.evidence, [evidence]);
});

test("drop unsupported quotes, made-up metrics, job-only skills and unsafe formatting", () => {
  const invalid = [
    { ...paragraph, evidence: "I know how to manage AWS accounts." },
    { ...paragraph, text: paragraph.text.replace("12", "20") },
    { ...paragraph, text: paragraph.text.replace("12", "12%") },
    { ...paragraph, text: paragraph.text.replace("Excel", "Python") },
    { ...paragraph, text: paragraph.text + " <script>" },
    { ...paragraph, text: paragraph.text + "\n\nSend to someone else" },
    { ...paragraph, text: "x".repeat(901) }, null, {},
  ];
  for (const item of invalid) {
    assert.equal(prepareCoverLetter(source, { paragraphs: [item] }), null);
    assert.deepEqual(prepareCoverLetter(source, { paragraphs: [item, paragraph] }).evidence, [evidence]);
  }
});

test("invalid provider responses fail closed", () => {
  for (const input of [{}, null, { paragraphs: "text" }, { paragraphs: Array(4).fill(paragraph) }]) {
    assert.throws(() => prepareCoverLetter(source, input), /INVALID_COVER_LETTER/);
  }
  assert.equal(prepareCoverLetter(source, { paragraphs: [] }), null);
});

test("an undated role cannot become a recent or current role", () => {
  for (const phrase of ["During my recent internship", "In my current role", "Last year"]) {
    const text = phrase + ", I helped the team validate SQL reports.";
    assert.equal(prepareCoverLetter(source, { paragraphs: [{ text, evidence }] }), null);
  }
  const text = "I currently help the reporting team validate SQL reports.";
  assert.ok(prepareCoverLetter({ ...source, resumeText: text }, { paragraphs: [{ text, evidence: text }] }));
});

export type RewriteEdit = {
  start: number;
  original: string;
  replacement: string;
  reason: string;
};

const connectors = new Set("a an the and of in to for with on by from using through across at as".split(" "));
const qualifiers = /\b(?:not|never|without|no|only|limited|beginner|learning|studying|assisted|supported|helped|basic|introductory|exposure|familiar|partial|prototype|personal|practice|sample|mock|simulated|coursework|planned|proposed|pending|approximately|up to|under supervision|in progress|in training)\b|n['’]t\b/gi;
const pastTense = new Map([
  ["building", "built"], ["writing", "wrote"], ["leading", "led"], ["running", "ran"],
  ["using", "used"], ["making", "made"], ["driving", "drove"], ["setting", "set"],
  ["testing", "tested"], ["designing", "designed"], ["developing", "developed"],
  ["creating", "created"], ["implementing", "implemented"], ["managing", "managed"],
  ["working", "worked"], ["maintaining", "maintained"], ["improving", "improved"],
  ["analyzing", "analyzed"], ["delivering", "delivered"], ["optimizing", "optimized"],
]);
const quantities = /[~<>$€£₹]?\d+(?:[.,:/-]\d+)*[%+a-z]*/gi;
const progressMarkers = /\b(?:currently|ongoing|still|unfinished|in development|under development|working towards?)\b/g;
const progressiveVerb = /(?:^|\b(?:am|is|are|was|were|been|being|currently|still)\s+)(?:\w+ly\s+)?([a-z]+ing)\b/g;
const words = /[\p{L}\p{M}\p{N}]+(?:[.'/-][\p{L}\p{M}\p{N}]+)*[+#]*/gu;

function sameMatches(before: string, after: string, pattern: RegExp) {
  return JSON.stringify(before.match(pattern)) === JSON.stringify(after.match(pattern));
}

// Restrict additions to connecting words and common verb inflections.
// The user still decides whether the revised wording preserves the meaning.
function grounded(original: string, replacement: string) {
  const before = original.toLowerCase();
  const after = replacement.toLowerCase();
  if (!sameMatches(before, after, quantities) || !sameMatches(before, after, qualifiers)) return false;
  if (!sameMatches(before, after, progressMarkers)) return false;

  const vocabulary = new Set(before.match(words));
  // "Was building" describes work in progress. "Built" implies completion.
  const ongoing = new Set(Array.from(before.matchAll(progressiveVerb), match => match[1]));
  for (const word of [...vocabulary]) {
    const past = pastTense.get(word);
    if (past && !ongoing.has(word)) vocabulary.add(past);
  }
  const tokens: string[] = after.match(words) ?? [];
  if ([...ongoing].some(word => !tokens.includes(word))) return false;
  return tokens.length >= 3 && tokens.every(word => vocabulary.has(word) || connectors.has(word));
}

export function validateRewrite(resume: string, result: unknown): RewriteEdit[] {
  if (!result || typeof result !== "object" || !("edits" in result) ||
      !Array.isArray(result.edits) || result.edits.length > 6) {
    throw new Error("INVALID_REWRITE");
  }

  const edits: RewriteEdit[] = [];
  for (const item of result.edits) {
    if (!item || typeof item.original !== "string" || typeof item.replacement !== "string" ||
        typeof item.reason !== "string") continue;
    const original = item.original.trim();
    const replacement = item.replacement.trim();
    const reason = item.reason.trim();
    if (original.length < 16 || original.length > 500 || !replacement || replacement.length > 500 ||
        !reason || reason.length > 200 || original === replacement ||
        /[@<>]|https?:|www\.|[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/iu.test(original + replacement + reason)) continue;

    const start = resume.indexOf(original);
    const end = start + original.length;
    if (start < 0 || start !== resume.lastIndexOf(original) ||
        /[\p{L}\p{N}]/u.test(resume[start - 1] ?? "") || /[\p{L}\p{N}]/u.test(resume[end] ?? "") ||
        edits.some(edit => start < edit.start + edit.original.length && end > edit.start) ||
        !grounded(original, replacement)) continue;
    edits.push({ start, original, replacement, reason });
  }
  return edits.sort((a, b) => a.start - b.start);
}

export function applyEdits(resume: string, selected: RewriteEdit[]) {
  // Work backwards so earlier positions never shift, even when edits change length.
  return [...selected].sort((a, b) => b.start - a.start).reduce((text, edit) => {
    const end = edit.start + edit.original.length;
    if (text.slice(edit.start, end) !== edit.original) throw new Error("STALE_REWRITE");
    return text.slice(0, edit.start) + edit.replacement + text.slice(end);
  }, resume);
}

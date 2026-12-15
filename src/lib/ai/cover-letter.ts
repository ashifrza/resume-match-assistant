type LetterSource = { roleTitle: string; companyName: string; resumeText: string; jobDescription: string };

const numberPattern = /[$€£₹]?\d+(?:[.,:/-]\d+)*[%+a-z]*/gi;
const timeClaims = /\b(?:recent(?:ly)?|current(?:ly)?|ongoing|last (?:year|month)|this (?:year|month))\b/gi;
const unsafe = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>@]|https?:|www\.|\*\*/iu;
const plain = (value: string) => value.replace(/\s+/g, " ").trim();

export function prepareCoverLetter(source: LetterSource, result: unknown) {
  if (!result || typeof result !== "object" || !("paragraphs" in result) ||
      !Array.isArray(result.paragraphs) || result.paragraphs.length > 3) {
    throw new Error("INVALID_COVER_LETTER");
  }

  const resume = plain(source.resumeText);
  // Treat unfamiliar names from the posting (e.g. Kubernetes) conservatively.
  // This is a guard against copied requirements, not a semantic fact checker.
  const known = new Set([resume, source.companyName, source.roleTitle].join(" ")
    .toLowerCase().match(/\b\w+(?:[.+#-]\w+)*\b/g));
  const names = Array.from(source.jobDescription.matchAll(/\b[A-Z]\w*(?:[.+#-]\w+)*\b/g))
    .filter(match => /[A-Z]/.test(match[0].slice(1)) ||
      !/(?:^|[.!?\n])[ \t]*$/.test(source.jobDescription.slice(0, match.index)))
    .map(match => match[0]);
  const jobOnly = new Set(names.map(name => name.toLowerCase()).filter(name => name.length > 2 && !known.has(name)));
  const body: string[] = [];
  const evidence = new Set<string>();
  for (const item of result.paragraphs) {
    if (typeof item?.text !== "string" || typeof item.evidence !== "string") continue;
    const text: string = item.text.trim();
    const quote = plain(item.evidence);
    if (text.length < 30 || text.length > 900 || quote.length < 16 || quote.length > 500 ||
        unsafe.test(text) || unsafe.test(quote) || !resume.includes(quote) || body.includes(text)) continue;

    // Each work example must have a real excerpt. Don't borrow metrics from
    // the job post or another section of the resume.
    const amounts = new Set(quote.match(numberPattern));
    if (text.match(numberPattern)?.some(amount => !amounts.has(amount))) continue;
    const timing = new Set(quote.toLowerCase().match(timeClaims));
    if (text.toLowerCase().match(timeClaims)?.some(claim => !timing.has(claim))) continue;
    if (text.match(/\b\w+(?:[.+#-]\w+)*\b/g)?.some(word => jobOnly.has(word.toLowerCase()))) continue;
    evidence.add(quote);
    body.push(text);
  }
  if (!body.length) return null;

  const company = plain(source.companyName);
  const target = plain(source.roleTitle) + (company ? " role at " + company : " role");
  const letter = [
    "Dear Hiring Team,",
    "I’m applying for the " + target + ".",
    ...body,
    "Thank you for considering my application. I’d welcome the chance to discuss the role.",
    "Sincerely,\n[Your name]",
  ].join("\n\n");
  return { letter, evidence: [...evidence] };
}

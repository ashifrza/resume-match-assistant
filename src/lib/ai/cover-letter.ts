type LetterSource = { roleTitle: string; companyName: string; resumeText: string };

const numberPattern = /[$€£₹]?\d+(?:[.,:/-]\d+)*[%+a-z]*/gi;
const unsafe = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}<>@]|https?:|www\.|\*\*/iu;
const plain = (value: string) => value.replace(/\s+/g, " ").trim();

export function prepareCoverLetter(source: LetterSource, result: unknown) {
  if (!result || typeof result !== "object" || !("paragraphs" in result) ||
      !Array.isArray(result.paragraphs) || result.paragraphs.length > 3) {
    throw new Error("INVALID_COVER_LETTER");
  }

  const resume = plain(source.resumeText);
  const body: string[] = [];
  const evidence = new Set<string>();
  for (const item of result.paragraphs) {
    if (typeof item?.text !== "string" || typeof item.evidence !== "string") continue;
    const text = item.text.trim();
    const quote = plain(item.evidence);
    if (text.length < 30 || text.length > 900 || quote.length < 16 || quote.length > 500 ||
        unsafe.test(text) || unsafe.test(quote) || !resume.includes(quote) || body.includes(text)) continue;

    // Each work example must have a real excerpt. Don't borrow metrics from
    // the job post or another section of the resume.
    const amounts = new Set(quote.match(numberPattern));
    if (text.match(numberPattern)?.some(amount => !amounts.has(amount))) continue;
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

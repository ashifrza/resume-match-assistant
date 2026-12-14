const base = "https://resume-match.local";

export function safeNextPath(value: unknown) {
  const fallback = "/dashboard";
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") ||
      value.includes("\\") || value.includes("\n") || value.includes("\r") || value.includes("\t")) {
    return fallback;
  }
  const parsed = new URL(value, base);
  // The normalized path will be resolved a second time by the redirect.
  if (parsed.origin !== base || parsed.pathname.startsWith("//")) return fallback;
  return parsed.pathname + parsed.search + parsed.hash;
}

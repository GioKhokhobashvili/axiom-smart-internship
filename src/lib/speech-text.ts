/** Citations ([1], [1][2] or [1, 2]) and markdown are visual annotations, not part of the spoken answer. */
export function speechText(content: string): string {
  const text = content
    .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, "")
    .replaceAll("**", "")
    .trim();
  if (!text || text.length > 5000) throw new Error("SPEECH_TEXT_INVALID");
  return text;
}

/** The language a reply is spoken in, taken from its script so the voice matches the answer. */
export function speechLanguage(text: string): "ka" | "ru" | "en" {
  if (/[\u10A0-\u10FF]/u.test(text)) return "ka";
  return /[\u0400-\u04FF]/u.test(text) ? "ru" : "en";
}

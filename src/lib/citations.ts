export type CitationSegment =
  { type: "text"; text: string } | { type: "citation"; index: number; label: string };

/**
 * Splits a reply into plain text and citation markers such as [1], [1][2] or [1, 2].
 * `index` is zero-based into the reply's own saved passages. A marker that points at a
 * passage the reply does not have stays plain text, so a link never opens the wrong passage.
 */
const MARKER = /\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g;

/**
 * Keeps only the passages a reply cites and renumbers its markers to match, in order of first
 * mention. Used where the reader must not receive passages the reply did not rely on.
 * A marker that points outside the passages is removed.
 */
export function keepCitedSources<T>(
  content: string,
  sources: T[],
): { content: string; sources: T[] } {
  const order: number[] = [];
  for (const match of content.matchAll(MARKER))
    for (const value of (match[1] ?? "").split(",").map((item) => Number(item.trim())))
      if (value >= 1 && value <= sources.length && !order.includes(value)) order.push(value);
  const rewritten = content.replace(MARKER, (_marker, list: string) => {
    const numbers = list
      .split(",")
      .map((item) => order.indexOf(Number(item.trim())) + 1)
      .filter((value) => value > 0);
    return numbers.length ? `[${[...new Set(numbers)].join(", ")}]` : "";
  });
  return {
    content: rewritten.replace(/[ \t]+([.,;:!?])/g, "$1").replace(/[ \t]{2,}/g, " "),
    sources: order.flatMap((value) => {
      const source = sources[value - 1];
      return source === undefined ? [] : [source];
    }),
  };
}

export function splitCitations(content: string, sourceCount: number): CitationSegment[] {
  const segments: CitationSegment[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last?.type === "text") last.text += text;
    else segments.push({ type: "text", text });
  };
  const pattern = /\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\]/g;
  let cursor = 0;
  for (const match of content.matchAll(pattern)) {
    const start = match.index ?? 0;
    const numbers = (match[1] ?? "").split(",").map((value) => Number(value.trim()));
    pushText(content.slice(cursor, start));
    cursor = start + match[0].length;
    if (numbers.some((value) => value < 1 || value > sourceCount)) {
      pushText(match[0]);
      continue;
    }
    for (const value of numbers)
      segments.push({ type: "citation", index: value - 1, label: `[${value}]` });
  }
  pushText(content.slice(cursor));
  return segments;
}

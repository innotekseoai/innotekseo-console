export interface ContentFact {
  type: "price" | "date" | "dimension" | "material" | "duration" | "contact" | "location" | "name";
  value: string;
  source: string;
  context: string;
}

const PATTERNS: Array<{ type: ContentFact["type"]; regex: RegExp }> = [
  { type: "price", regex: /[£$€]\s?\d[\d,.]+(?:\s*[-–]\s*[£$€]?\s?\d[\d,.]+)?/g },
  { type: "contact", regex: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g },
  { type: "contact", regex: /(?:\+?\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}\b/g },
  { type: "dimension", regex: /\b\d+(?:\.\d+)?\s*(?:mm|cm|m|inches?|in|ft|"|')\b/gi },
  { type: "dimension", regex: /\b\d+\s*[×x×]\s*\d+(?:\s*[×x×]\s*\d+)?\s*(?:mm|cm|m)?\b/gi },
  { type: "duration", regex: /\b\d+[-–]\d+\s*(?:business\s+)?(?:working\s+)?(?:days?|weeks?|hours?|minutes?)\b/gi },
  { type: "material", regex: /\b(?:PLA|PETG|ABS|resin|UV-cured resin|nylon|TPU|carbon fibre|stainless steel|aluminium|wood|bamboo|silicone|ceramic)\b/gi },
  { type: "date", regex: /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/gi },
  { type: "date", regex: /\b(?:Founded|Established|Since|Est\.?)\s+(?:in\s+)?\d{4}\b/gi },
  { type: "location", regex: /\b(?:London|Manchester|Birmingham|Bristol|Leeds|Glasgow|Edinburgh|Liverpool|Sheffield|UK|United Kingdom|England|Scotland|Wales)\b/gi },
];

/**
 * Extract verifiable facts from page content using regex patterns.
 * Returns deduplicated facts with surrounding context.
 */
export function extractFacts(content: string, sourcePath: string): ContentFact[] {
  // Strip HTML tags for text extraction but keep structure for context
  const textContent = content.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

  const facts: ContentFact[] = [];
  const seen = new Set<string>();

  for (const { type, regex } of PATTERNS) {
    // Reset regex state
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(textContent)) !== null) {
      const value = match[0].trim();
      const key = `${type}:${value.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Extract surrounding context (up to 80 chars each side)
      const start = Math.max(0, match.index - 80);
      const end = Math.min(textContent.length, match.index + value.length + 80);
      const context = textContent.slice(start, end).trim();

      facts.push({ type, value, source: sourcePath, context });
    }
  }

  return facts;
}

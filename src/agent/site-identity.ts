import fs from "node:fs";
import path from "node:path";

/**
 * Site identity snapshot — captures brand voice, page structure,
 * and existing content patterns for consistent content generation.
 */
export interface SiteIdentity {
  brandName: string;
  brandVoice: string;
  pageStructure: string;
  existingTopics: string[];
  factsSummary: string;
}

/**
 * Key pages to read for identity extraction (in priority order).
 * We read 3-5 pages to understand the site's tone and structure.
 */
const IDENTITY_PAGES = [
  "src/pages/index.astro",
  "src/pages/about-us.astro",
  "src/pages/about.astro",
  "src/pages/services/index.astro",
  "src/pages/services.astro",
  "src/pages/contact-us.astro",
  "src/pages/contact.astro",
  "index.html",
  "about.html",
];

/**
 * Build a site identity snapshot by reading key pages.
 * Results should be cached per session — call once, reuse for all content generation.
 */
export function buildSiteIdentity(projectDir: string, brandName: string): SiteIdentity {
  const pageContents: Array<{ path: string; content: string }> = [];

  // Read up to 4 key pages
  for (const relPath of IDENTITY_PAGES) {
    if (pageContents.length >= 4) break;
    const absPath = path.join(projectDir, relPath);
    try {
      if (fs.existsSync(absPath)) {
        const content = fs.readFileSync(absPath, "utf-8");
        pageContents.push({ path: relPath, content: content.slice(0, 3000) }); // Cap per page
      }
    } catch { /* skip unreadable */ }
  }

  // Extract page structure patterns (frontmatter, imports, layout)
  const pageStructure = extractPageStructure(pageContents);

  // Extract brand voice from prose content
  const brandVoice = extractBrandVoice(pageContents, brandName);

  // Extract existing topics
  const existingTopics = extractTopics(pageContents);

  // Load facts summary
  const factsSummary = loadFactsSummary(projectDir);

  return { brandName, brandVoice, pageStructure, existingTopics, factsSummary };
}

function extractPageStructure(pages: Array<{ path: string; content: string }>): string {
  const patterns: string[] = [];

  for (const page of pages) {
    const { content } = page;

    // Extract frontmatter pattern
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
    if (fmMatch) {
      const fm = fmMatch[1]!;
      const imports = fm.split("\n").filter((l) => l.startsWith("import ")).slice(0, 5);
      const consts = fm.split("\n").filter((l) => l.trim().startsWith("const ")).slice(0, 3);
      if (imports.length > 0) {
        patterns.push(`Page ${page.path} uses imports: ${imports.map((i) => i.trim()).join("; ")}`);
      }
      if (consts.length > 0) {
        patterns.push(`Variables: ${consts.map((c) => c.trim().split("=")[0]!.replace("const ", "").trim()).join(", ")}`);
      }
    }

    // Extract layout component
    const layoutMatch = content.match(/<(\w+Layout|PageLayout|BaseLayout)\s/);
    if (layoutMatch) {
      patterns.push(`Layout component: <${layoutMatch[1]}>`);
    }
  }

  return patterns.length > 0
    ? patterns.slice(0, 8).join("\n")
    : "Standard HTML/Astro page structure";
}

function extractBrandVoice(pages: Array<{ path: string; content: string }>, brandName: string): string {
  // Collect prose text (strip HTML tags, frontmatter, scripts)
  const proseChunks: string[] = [];
  for (const page of pages) {
    let text = page.content;
    // Remove frontmatter
    text = text.replace(/^---[\s\S]*?---/, "");
    // Remove script/style blocks
    text = text.replace(/<script[\s\S]*?<\/script>/gi, "");
    text = text.replace(/<style[\s\S]*?<\/style>/gi, "");
    // Remove HTML tags
    text = text.replace(/<[^>]+>/g, " ");
    // Collapse whitespace
    text = text.replace(/\s+/g, " ").trim();
    if (text.length > 50) {
      proseChunks.push(text.slice(0, 500));
    }
  }

  if (proseChunks.length === 0) return "Professional and clear";

  // Analyze tone indicators
  const allProse = proseChunks.join(" ").toLowerCase();
  const traits: string[] = [];

  if (allProse.includes("we ") || allProse.includes("our ")) traits.push("uses first-person plural (we/our)");
  if (allProse.includes("you ") || allProse.includes("your ")) traits.push("addresses reader directly (you/your)");
  if (allProse.length > 500 && !allProse.includes("!")) traits.push("measured tone, no exclamation marks");
  if (allProse.includes("!")) traits.push("energetic, uses exclamation marks");
  if (allProse.includes("expert") || allProse.includes("trusted") || allProse.includes("proven")) traits.push("emphasizes expertise and trust");
  if (allProse.includes("innovat") || allProse.includes("cutting-edge") || allProse.includes("modern")) traits.push("forward-looking, innovation-focused");
  if (/\b(uk|united kingdom|london|british)\b/i.test(allProse)) traits.push("UK-focused");

  return traits.length > 0
    ? `Brand: ${brandName}. Voice: ${traits.join("; ")}.`
    : `Brand: ${brandName}. Professional tone.`;
}

function extractTopics(pages: Array<{ path: string; content: string }>): string[] {
  const topics: string[] = [];
  for (const page of pages) {
    // Extract H1 and H2 headings
    const headings = page.content.match(/<h[12][^>]*>(.*?)<\/h[12]>/gi) ?? [];
    for (const h of headings) {
      const text = h.replace(/<[^>]+>/g, "").trim();
      if (text.length > 3 && text.length < 100) {
        topics.push(text);
      }
    }
    // Extract title from frontmatter
    const titleMatch = page.content.match(/const\s+title\s*=\s*["'`](.+?)["'`]/);
    if (titleMatch) topics.push(titleMatch[1]!);
  }
  return [...new Set(topics)].slice(0, 15);
}

function loadFactsSummary(projectDir: string): string {
  const factsPath = path.join(projectDir, ".innotekseo", "facts.json");
  try {
    if (!fs.existsSync(factsPath)) return "";
    const data = JSON.parse(fs.readFileSync(factsPath, "utf-8")) as {
      brandName?: string;
      facts?: Array<{ type: string; value: string }>;
    };
    if (!data.facts || data.facts.length === 0) return "";
    return data.facts
      .slice(0, 20)
      .map((f) => `- ${f.type}: ${f.value}`)
      .join("\n");
  } catch { return ""; }
}

/**
 * Format site identity as context text for injection into agent prompts.
 */
export function formatSiteIdentityContext(identity: SiteIdentity): string {
  const sections: string[] = [
    `## Site Identity — ${identity.brandName}`,
    "",
    `**Voice & Tone:** ${identity.brandVoice}`,
    "",
    "**Page Structure (match this pattern):**",
    identity.pageStructure,
  ];

  if (identity.existingTopics.length > 0) {
    sections.push("", "**Existing Content Topics (don't duplicate):**");
    sections.push(identity.existingTopics.map((t) => `- ${t}`).join("\n"));
  }

  if (identity.factsSummary) {
    sections.push("", "**Verified Facts (use these, don't invent new ones):**");
    sections.push(identity.factsSummary);
  }

  return sections.join("\n");
}

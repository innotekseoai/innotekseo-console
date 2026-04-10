import type { TerminalMessage } from "../../stream-adapter.js";

/** Extract text content from an MCP tool result. MCP returns { content: [{ type: "text", text: "..." }] } */
export function extractMcpText(result: unknown): string {
  if (typeof result === "string") return result;
  const r = result as { content?: Array<{ type?: string; text?: string }> } | null;
  if (r?.content && Array.isArray(r.content)) {
    return r.content
      .filter((c) => c.type === "text" && c.text)
      .map((c) => c.text)
      .join("\n");
  }
  return JSON.stringify(result, null, 2);
}

export function isMcpError(result: unknown): boolean {
  const r = result as { isError?: boolean } | null;
  return r?.isError === true;
}

export const SUGGESTION_MAP: Record<string, string[]> = {
  audit: ["/act", "/write", "/fix"],
  scan: ["/audit", "/newBlog"],
  fix: ["! git diff", "/audit"],
  schema: ["/meta", "/audit"],
  meta: ["/schema", "/audit"],
  competitor: ["/act", "/write", "/newBlog"],
  localize: ["! git diff", "/audit"],
  newBlog: ["! git diff", "/audit"],
};

let msgCounter = 0;
export function nextId(prefix: string): string {
  return `${prefix}-${Date.now()}-${msgCounter++}`;
}

/**
 * Extract analysisId (UUID) from MCP audit response text.
 * Returns the first UUID found, or null if none.
 */
export function extractAnalysisId(text: string): string | null {
  const match = text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return match?.[0] ?? null;
}

export function buildInstructionPrompt(source: string, planPath: string, framework: string): string {
  return `You have analysis data from ${source} saved at ${planPath}. Also run scan_project to get the local file inventory.

Based on the analysis data AND the local project scan, generate a REMEDIATION INSTRUCTIONS file. This must be a precise, machine-readable instruction set — NOT a vague report.

You MUST write the file to .innotekseo/remediation-instructions.md using write_file. Use this EXACT format:

# InnotekSEO Remediation — Instructions

**Project:** (project name)
**Date:** ${new Date().toISOString().split("T")[0]}
**Framework:** ${framework}

---

## Approved Changes (DO these)

### Change N — (short description)

**File:** \`src/pages/path.astro\`
**Action:** (what to change)

**Before (old_text for edit_file):**
\`\`\`${framework === "astro" ? "astro" : "html"}
(exact current code block spanning the ENTIRE region being changed — from imports through the layout tag if both frontmatter and template are changing)
\`\`\`

**After (new_text for edit_file):**
\`\`\`${framework === "astro" ? "astro" : "html"}
(exact replacement — use as few edit_file calls as possible per file, ideally one covering all changes)
\`\`\`

**Rules:**
- (any constraints for this change)

(Repeat for each change)

---

## New Content Recommendations (for content worker)

If the analysis recommends creating new pages, sections, or expanding content, list them here using this format:

### Content N — (short description)

**Target File:** \`src/pages/path.astro\`
**Type:** faq-page | service-page | landing-page | section-expansion
**Action:** What to create or expand
**Word Count:** 400-800
**Key Topics:** topic1, topic2
**Context:** Why this content is needed (from the analysis findings)

---

## Blog Post Recommendations

If the analysis suggests blog posts, case studies, or articles, list them here:

### Blog N — (title)

**Target File:** \`src/pages/blog/suggested-slug.astro\` (or matching existing blog structure)
**Title:** "Exact title"
**Word Count:** 500-800
**Key Topics:** What to cover
**Target Keywords:** Primary keywords
**Context:** Why this post addresses a competitive gap

---

## Rejected Changes (DO NOT do these)

### Rejection N — Do NOT (description)
**Why rejected:** (reason)
**Rule:** (what to follow instead)

---

## Syntax Rules
1. (framework-specific rules)

## Content Rules
1. Preserve existing schema blocks — enhance them, don't remove them
2. Preserve verifiable facts and prices — they're hard-won data
3. Use only real, verified data from the site. If a detail (phone, address, founding date) isn't on any page, note it as "owner to provide" in the Rejected Changes section
4. Make surgical edits — small targeted improvements, not page rewrites
5. H1 pattern: "Topic — Brand" (e.g., "Cloud Services — Najmi Services"). Short and clear.
6. H2 headings must be self-explanatory out of context: NOT "Our Approach" but "Brand Approach to Topic"
7. First paragraph should be an entity block: brand + founder + location + industry + verifiable fact
8. Brand name appears 3+ times in visible prose per page
9. Keep dynamic expressions like {new Date().getFullYear()} intact
10. Skip redirect/stub pages (meta refresh only)
11. JSON-LD: use @id references to global entities, don't duplicate. Include page-specific schema (Service, BlogPosting, FAQPage)
12. FAQ: always pair visible HTML (<dl>/<dt>/<dd>) with FAQPage JSON-LD. Never one without the other.
13. After changes, update llms.txt with fact-dense entries for new/modified pages

---

## Summary

| # | File | Change | Lines affected |
|---|------|--------|---------------|
(one row per change)

**Total files modified:** X
**Total new files:** 0
**Expected diff size:** ~N lines

GENERATING INSTRUCTIONS — follow these guidelines:
- Use RELATIVE file paths from the project root (e.g., \`src/pages/about-us.astro\`).
- Each Approved Change needs exact Before/After code blocks that work directly with edit_file.
- Read each file ONCE with read_file to get current content for the Before blocks. If you already read a file earlier in this conversation, do NOT re-read it — use the content you already have.
- If a change feels risky or you're unsure, put it in Rejected Changes — better safe than sorry.
- Focus on small, high-value improvements: entity clarity, fact enrichment, schema enhancement.
- After writing the instructions file, present a brief summary (file count + expected changes). Do NOT re-explain the plan.

CONTENT QUALITY — aim for natural, high-quality output:
- Write H1s like a human would: "Cloud Services — Najmi Services" not "Custom Application Development & Microsoft Power Platform Solutions by Najmi Services Ltd". Short and clear wins.
- Weave brand mentions naturally. One or two per section, where they flow. If it sounds forced when read aloud, rephrase.
- Use verified data only. If a detail (phone, address, founding date) isn't on the site, list it in Rejected Changes as "owner to provide" — this is more helpful than inventing it.
- Keep dynamic expressions like \`{new Date().getFullYear()}\` — they're there for a reason.
- Skip redirect/stub pages (meta refresh only). No SEO value.
- For JSON-LD, include what you can verify from the page. Leave out fields you'd have to guess.
- Match the site's existing style: if titles use em dashes (—), stay consistent.

ASTRO FRONTMATTER RULE — CRITICAL:
Each .astro file has exactly ONE frontmatter block between \`---\` fences. When extracting title/description to const variables, the Before block must span from the opening \`---\` through the closing \`---\` AND the layout tag. The After block replaces it ALL as one unit.

CORRECT example:
Before:
\`\`\`
---
import PageLayout from '@/layouts/PageLayout.astro';
---

<PageLayout title="My Title" description="My desc">
\`\`\`

After:
\`\`\`
---
import PageLayout from '@/layouts/PageLayout.astro';

const title = "My Title";
const description = "My desc";
---

<PageLayout title={title} description={description}>
\`\`\`

WRONG — do NOT create a separate frontmatter block for const declarations:
\`\`\`
---
const title = "My Title";
---
---
import PageLayout from '@/layouts/PageLayout.astro';
---
\`\`\``;
}

import type { CommandDefinition } from "../types.js";
import { MAX_TOOL_CALLS } from "../../rules/constants.js";

export const newBlogCommand: CommandDefinition = {
  name: "newBlog",
  description: "Create a new SEO-optimized blog post following project skill rules",
  category: "content",
  type: "agentic",
  source: "built-in",
  args: [
    { name: "topic", description: "Blog post topic or title", required: true },
    { name: "keywords", description: "Target keywords (comma-separated)", required: false, default: "" },
  ],
  agentPrompt: `Create a new blog post about: $input.topic
Target keywords: $input.keywords

WORKFLOW (follow strictly):

1. READ CONTEXT:
   a. Read seo.md (or .innotekseo/INNOTEKSEO.md) for content rules and the entity data block template.
   b. Try to read .innotekseo/facts.json for verified facts (brand name, founder, address, phone, certifications, team size). If not found, read 1-2 existing pages to extract entity data.
   c. Run scan_project to see existing pages and blog structure.
   d. Read 1-2 existing blog posts to learn the EXACT frontmatter format, imports, and layout used.

2. PLAN THE POST:
   a. Choose a slug following existing naming patterns.
   b. Determine the file path (match existing blog/page structure).
   c. Plan 3-5 H2 sections. Every H2 must be self-explanatory out of context — NOT "Our Approach" but "[Brand] Approach to [Topic]".
   d. Identify at least 5 verifiable facts to include (metrics, dates, prices, certifications, SLA numbers — not vague claims).

3. GENERATE CONTENT (GEO-compliant):
   a. H1: "{Topic} — {Brand Name}" pattern. Short and clear.
   b. First paragraph MUST be an entity data block:
      "[Brand], founded by [Founder] and headquartered at [Address], is a [Industry] delivering [topic-specific service]. [Verifiable metric]. Contact: [phone/email]."
   c. Brand name appears 3+ times in visible prose (H1 + first paragraph + H2 or CTA).
   d. 5+ verifiable facts minimum (10+ for detailed pages). Use real metrics from facts.json, not vague claims.
   e. Fact density: target under 80 words per fact.
   f. 400-800 words total.
   g. Match the frontmatter format of existing pages EXACTLY (same imports, same layout, same prop style).

4. ADD SCHEMA:
   a. BlogPosting schema with author (use @id reference to Person in BaseLayout), datePublished, publisher (use @id reference to Organization).
   b. If FAQ content exists: add BOTH visible HTML (<dl> with <dt>/<dd>) AND matching FAQPage JSON-LD.
   c. Add schema via <Fragment slot="head"> or equivalent pattern from existing pages.

5. SITE INTEGRATION:
   a. Read public/llms.txt and add a fact-dense entry: "[Brand] [does what] [verifiable metrics]. Contact: [phone]."
   b. Try to read navigation data files and add the new page. If unsure of format, note what needs manual update.

6. VERIFY:
   a. Run "npm run build" to verify build passes.
   b. If build fails, read the error, fix with edit_file, rebuild.

7. OUTPUT SUMMARY:
   - File: (path)
   - Words: X | Facts: X | Ratio: Y words/fact
   - Brand mentions: X
   - Schema: BlogPosting, (FAQPage if applicable)
   - llms.txt: updated/skipped
   - Navigation: updated/needs manual update

Maximum ${MAX_TOOL_CALLS} tool calls. Generate in ONE pass.`,
};

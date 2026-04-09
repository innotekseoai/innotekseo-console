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
   a. Read seo.md (or .innotekseo/INNOTEKSEO.md) for the new page checklist and content rules.
   b. Try to read .innotekseo/facts.json for verified facts (prices, contact info, materials, brand name). If not found, skip — use facts from existing pages instead.
   c. Run scan_project to see existing pages and blog post structure.
   d. Read 1-2 existing blog posts to learn the frontmatter format and import patterns.

2. PLAN THE POST:
   a. Choose a slug following existing naming patterns.
   b. Determine the file path (match existing blog structure).
   c. Plan 3-5 sections with descriptive H2s that include the brand name or topic.
   d. Identify at least 5 verifiable facts from facts.json or existing site content to include.

3. GENERATE CONTENT:
   a. Follow seo.md rules:
      - H1 includes brand name
      - Brand name appears 3+ times in visible prose
      - First paragraph: brand + industry + location (from facts.json)
      - Fact density ratio under 80 (400-800 words, 5+ facts)
   b. Match the frontmatter format of existing blog posts exactly.
   c. Generate JSON-LD schema:
      - Article with datePublished, author, publisher
      - FAQPage if content includes Q&A pairs
   d. Write the file using write_file (new file, so write_file is correct).

4. UPDATE SITE:
   a. Read public/llms.txt and add an entry with title + description + verifiable facts.
   b. Note any navigation updates needed (do not auto-edit nav without approval).

5. VERIFY:
   a. Run run_shell with "npm run build" to verify build passes.
   b. If build fails, read the error, fix with edit_file, and rebuild.

6. OUTPUT SUMMARY:
   - File created: (path)
   - Word count: X
   - Fact count: X (ratio: Y words/fact)
   - Schemas: Article, (FAQPage if applicable)
   - llms.txt: updated
   - Navigation: needs manual update at (file path)

QUALITY GUIDELINES:
- Draw facts from .innotekseo/facts.json (if available) or existing site content. For specific data like prices, dimensions, or contact info — use what's on the site rather than inventing.
- Match the frontmatter format of existing blog posts exactly.
- Write in the site's brand voice — check existing pages for tone.
- Make the content genuinely useful to readers, not just SEO filler.
- Include real examples, actionable advice, or insights that demonstrate expertise.
- Maximum ${MAX_TOOL_CALLS} tool calls. Generate the post in ONE pass.`,
};

import type { CommandDefinition } from "../types.js";

export const metaCommand: CommandDefinition = {
  name: "meta",
  description: "Generate optimized SEO title tags and meta descriptions for pages",
  category: "seo",
  type: "agentic",
  source: "built-in",
  args: [
    { name: "target", description: "Specific page path to optimize, or 'all'", required: false, default: "all" },
  ],
  agentPrompt: `Generate SEO-optimized title tags and meta descriptions for the website pages.

WORKFLOW:
1. Run scan_project to see all pages and their current titles/descriptions.
2. Check if a cached analysisId exists (it will be in your context as "Cached Analysis"). If so, use it with run_bulk_meta for each page — pass analysisId, the page URL, and storagePath.
3. If run_bulk_meta is NOT available or no analysisId cached:
   a. Read seo.md for title/description rules
   b. Read .innotekseo/facts.json for brand name and verified facts
   c. For pages missing titles or descriptions, read a SAMPLE (max 10) using read_file
   d. Generate titles (under 60 chars, include brand) and descriptions (under 160 chars, compelling)
4. Show current vs suggested title/description for each page.
5. Apply changes using edit_file.

Target: $input.target

IMPORTANT:
- Titles: under 60 chars, unique per page, include brand name from facts.json.
- Descriptions: under 160 chars, action-oriented, include primary keywords.
- Copy existing strings EXACTLY when extracting to variables — do not rewrite.
- Do NOT loop. Produce the report in ONE pass.`,
};

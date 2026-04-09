import type { CommandDefinition } from "../types.js";

export const schemaCommand: CommandDefinition = {
  name: "schema",
  description: "Generate JSON-LD structured data (schema markup) for pages in the project",
  category: "seo",
  type: "agentic",
  source: "built-in",
  args: [
    { name: "target", description: "Specific page path to generate schema for, or 'all'", required: false, default: "all" },
  ],
  agentPrompt: `Generate JSON-LD structured data (Schema.org) for the website pages.

WORKFLOW:
1. Run scan_project to see all pages and which already have schemas.
2. Check if a cached analysisId exists (it will be in your context as "Cached Analysis"). If so, use it with run_bulk_schema for each page — pass analysisId, the page URL, and storagePath.
3. If run_bulk_schema is NOT available or no analysisId cached:
   a. Read seo.md for schema requirements per page type
   b. Read .innotekseo/facts.json for verified facts to embed in schemas
   c. For each page without schema (max 10 at a time), read using read_file
   d. Generate appropriate JSON-LD following seo.md rules
4. Write the updated files using edit_file.

Target: $input.target

IMPORTANT:
- JSON-LD MUST be valid JSON. The edit_file tool validates it — if you see warnings, fix them.
- Use facts from facts.json — NEVER invent prices, dates, or dimensions.
- Do NOT loop. Generate schemas in ONE pass.
- If targeting "all", process in batches of 5-10 pages.`,
};

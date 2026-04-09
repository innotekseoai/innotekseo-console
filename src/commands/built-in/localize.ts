import type { CommandDefinition } from "../types.js";

export const localizeCommand: CommandDefinition = {
  name: "localize",
  description: "Rewrite page content optimized for a specific city or location",
  category: "content",
  type: "agentic",
  source: "built-in",
  args: [
    { name: "city", description: "Target city for localization", required: true },
    { name: "page", description: "Specific page to localize", required: false, default: "" },
  ],
  agentPrompt: `Rewrite website content optimized for a specific geographic location.

WORKFLOW:
1. Read the target page (or homepage if none specified) using read_file.
2. If the run_localizer tool is available AND a cached analysisId exists in your context, use it — pass analysisId, storagePath, page URL, and target city.
3. Otherwise (no MCP, no cached analysis, or run_localizer unavailable), do a local rewrite:
   a. Read seo.md for entity clarity and fact density rules
   b. Try to read .innotekseo/facts.json for verified location data (skip if not found)
   c. Rewrite the content manually:
      - Add city name naturally in headings and body text
      - Include local references where appropriate
      - Update JSON-LD schema with local area information
4. Write the updated content using edit_file.
5. Show a clear summary of key changes.

Target city: $input.city
Target page: $input.page

IMPORTANT:
- Maintain the original tone and brand voice.
- Do NOT over-stuff with location keywords.
- Do NOT remove existing content — only add/modify.
- Use facts from .innotekseo/facts.json or existing content — do not invent local details.
- Do NOT loop. One read, one edit per page.`,
};

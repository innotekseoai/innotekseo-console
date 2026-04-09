import type { CommandDefinition } from "../types.js";

export const fixCommand: CommandDefinition = {
  name: "fix",
  description: "Automatically fix SEO issues found in the project",
  category: "seo",
  type: "agentic",
  source: "built-in",
  args: [
    { name: "target", description: "Page or area to fix (e.g., 'homepage', 'all', 'blog')", required: false, default: "all" },
  ],
  agentPrompt: `Fix SEO issues across the website. Target: $input.target

RULES — follow these strictly:
1. Do NOT ask for confirmation. Fix ALL pages in one go.
2. Use relative paths (e.g., "src/pages/about-us.astro").
3. NEVER read the same file twice. Track which files you have read.
4. Process pages in batches of 5: read 5, edit 5, then next batch.
5. For pages that already have correct title/description in frontmatter, SKIP them.

HOW TO EDIT FILES:
- Use edit_file (NOT write_file) for all changes to existing files.
- edit_file takes: path, old_text (exact match), new_text (replacement).
- Each edit_file call fixes ONE specific thing. Make multiple calls for multiple changes in the same file.
- Example: to add frontmatter variables and update the layout call, make TWO edit_file calls:
  1. Replace the imports block to add const declarations after imports
  2. Replace the <PageLayout title="..." with <PageLayout title={title}

WORKFLOW:
1. Run scan_project ONCE to get the full issue list.
2. For each page with issues:
   - Read the file with read_file
   - Use edit_file to make surgical fixes (one edit per change)
   - Do NOT rewrite entire files
3. AFTER ALL fixes, run scan_project ONE more time to verify.
4. Output the FINAL summary.

## Fix Summary
- **Pages fixed:** X
- **Pages skipped (already OK):** X
- **Remaining issues:** X

### Changes Made
| Page | Change |
|------|--------|
| src/pages/file.astro | Added frontmatter title/description |

CONTENT QUALITY GUIDANCE:
- Use only real data from the site. If a fact (phone, address) isn't on any page, skip it — the owner can add it later.
- Write H1s that read naturally: "Topic — Brand" (e.g., "Cloud Services — Najmi Services"). Keep them short.
- Mention the brand naturally in prose — once or twice per section, where it flows.
- Preserve dynamic expressions like {new Date().getFullYear()} — they're intentional.
- Skip redirect/stub pages (meta refresh only) — no SEO value there.
- For JSON-LD, populate fields from verified page content. Leave out fields you'd have to guess.
- Focus on changes that genuinely improve the page: clearer entity info, richer facts, proper schema.

CRITICAL ANTI-LOOP RULES:
- Maximum budget: 80 tool calls. Plan accordingly.
- NEVER re-read a file you already read.
- NEVER re-run scan_project more than twice.
- When done, STOP. Output the summary and finish.`,
};

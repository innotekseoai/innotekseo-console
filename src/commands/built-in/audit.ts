import type { CommandDefinition } from "../types.js";

export const auditCommand: CommandDefinition = {
  name: "audit",
  description: "Run a full SEO audit and produce a remediation plan",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [
    { name: "target", description: "Specific page to audit, or 'all'", required: false, default: "all" },
  ],
  agentPrompt: `Run a comprehensive SEO audit and produce an actionable remediation plan.

CRITICAL RULES:
- This is an AUDIT. Do NOT call edit_file or write_file. You are ONLY analyzing and reporting.
- Do NOT modify any files. Only use read_file and scan_project to gather information.
- Your output is the audit report — the user will run /fix or /act separately to apply changes.

WORKFLOW:
1. Run scan_project to get a full inventory of all pages and their issues.
2. If get_geo_audit is available AND the project has a live URL, call it for real SEO scores.
3. If get_geo_audit is NOT available, read a SAMPLE of 5-10 pages with issues using read_file.
4. If generate_remediation_strategy is available, call it with the audit data.
5. Based on ALL findings, produce the output below.

Target: $input.target

OUTPUT FORMAT — you MUST end with this exact structure:

## Audit Results
| Page | Title | Description | Schema | Content | Issues |
|------|-------|-------------|--------|---------|--------|
(one row per page, keep it concise)

## Remediation Plan

### Phase 1: Critical (blocks indexing or breaks pages)
For each fix:
- **File:** \`src/pages/path.astro\`
- **Issue:** What's wrong
- **Fix:** Exact change to make

### Phase 2: High Priority (hurts rankings)
Same format.

### Phase 3: Medium Priority (optimization)
Same format.

## Summary
- Critical issues: X
- High priority: X
- Medium priority: X
- Pages OK: X

The plan must be SPECIFIC — file paths, line-level detail, exact text to add. Not vague.
Do NOT read every page — sample 5-10 max. Do NOT loop. ONE pass.
REMINDER: Do NOT edit or write any files. Report only.

CONTENT QUALITY GUIDANCE:
- Write H1 titles that are clear and concise: "Topic — Brand Name" (e.g., "Cloud Services — Najmi Services"). Short titles perform better.
- Use real, verified data only. If contact info or business details aren't on the site yet, flag them as "owner needs to provide" rather than inventing values.
- Keep dynamic expressions like {new Date().getFullYear()} — they're intentional.
- Skip redirect/stub pages (meta refresh only) — they don't need SEO work.
- Weave the brand name naturally into prose — once or twice per section is plenty. It should read well aloud.
- For JSON-LD, include fields you can verify from the page content. Omit fields you'd have to guess at.
- Focus recommendations on what adds real value: better entity clarity, richer facts, proper schema types.`,
};

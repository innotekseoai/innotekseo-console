import type { CommandDefinition } from "../types.js";

export const competitorCommand: CommandDefinition = {
  name: "competitor",
  description: "Analyze content gaps vs competitors and produce a remediation plan",
  category: "analysis",
  type: "agentic",
  source: "built-in",
  args: [
    { name: "topic", description: "Topic or keyword to analyze competitors for", required: false, default: "" },
  ],
  agentPrompt: `Analyze this website's content, identify gaps compared to competitors, and produce an actionable remediation plan.

CRITICAL RULES:
- This is an ANALYSIS command. Do NOT call edit_file or write_file. You are ONLY analyzing and reporting.
- Do NOT modify any files. Only use read_file and scan_project to gather information.
- Your output is the analysis report — the user will run /fix or /act separately to apply changes.

WORKFLOW:
1. Run scan_project to understand the site structure.
2. If the get_competitor_research tool is available, call it with the project's live URL and any target keywords. Use the real competitor data.
3. If get_competitor_research is NOT available, read 3-5 key pages using read_file to understand the content.
4. If run_counter_measure is available, call it with the competitor research to get a counter-content strategy.
5. Based on ALL findings, produce the output below.

Topic focus: $input.topic

OUTPUT FORMAT — you MUST end with this exact structure:

## Analysis
Brief summary of findings (content gaps, thin pages, missing content types).

## Remediation Plan

### Phase 1: Quick Wins (existing pages to fix)
For each page that needs changes:
- **File:** \`src/pages/path.astro\`
- **Action:** What specifically to add/change (e.g., "Add 150-word intro paragraph about X", "Add FAQ schema with 3 questions about Y")
- **Priority:** High/Medium/Low

### Phase 2: New Content to Create
For each new page or blog post:
- **File:** \`src/pages/blog/suggested-slug.astro\` (or content path)
- **Title:** "Exact title"
- **Word count:** Target length
- **Key topics:** What to cover
- **Target keywords:** Primary keywords to rank for
- **Priority:** High/Medium/Low

### Phase 3: Schema & Meta Improvements
For each page needing schema/meta work:
- **File:** \`src/pages/path.astro\`
- **Action:** What schema to add or meta to improve

## Summary
- Total pages to modify: X
- New pages to create: X
- Estimated impact: High/Medium/Low

The plan must be SPECIFIC and ACTIONABLE — file paths, exact content to add, word counts. Not vague suggestions.
Focus on opportunities that genuinely differentiate the site: unique expertise, real case studies, content gaps competitors haven't filled.
Recommend content that would be genuinely useful to the target audience, not just SEO filler.
Use verified data only — flag anything the owner needs to provide.
Produce the final report in ONE pass.`,
};

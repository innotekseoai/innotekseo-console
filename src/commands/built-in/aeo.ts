import type { CommandDefinition } from "../types.js";

export const aeoCommand: CommandDefinition = {
  name: "aeo",
  description: "Analyze content for Answer Engine Optimization (AI-citability)",
  category: "analysis",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [
    { name: "target", description: "Specific page to analyze, or 'all'", required: false, default: "all" },
  ],
  agentPrompt: `Act as an Answer Engine Optimization (AEO) expert. Analyze this website's content for AI-citability — how well AI search engines (ChatGPT, Google AI Overviews, Perplexity, voice assistants) can extract, understand, and cite it.

Target: $input.target

WORKFLOW:
1. Run scan_project to get the page inventory
2. Read 3-5 key pages (homepage, about, 1-2 service pages, contact)
3. Check for public/llms.txt (critical for AI discovery)
4. Evaluate each page against the AEO criteria below
5. Output the structured report

AEO EVALUATION CRITERIA:

**1. Structured Answers (weight: high)**
- Does each page have clear, concise definitions in the first paragraph?
- Are key answers front-loaded (not buried in prose)?
- Could an AI extract a 40-60 word answer from the page?

**2. Content Structure (weight: high)**
- Are bullet points and numbered lists used for key information?
- Are there clear H2/H3 question-answer patterns?
- Is information organized in scannable blocks, not walls of text?

**3. FAQ Sections (weight: high)**
- Does the page have explicit FAQ sections with Q&A pairs?
- Is FAQPage JSON-LD schema present for FAQ content?
- Are questions phrased naturally (voice search friendly)?

**4. Schema Markup (weight: high)**
- Organization schema with disambiguatingDescription?
- FAQPage, HowTo, or Article schema where appropriate?
- Product/Service schema with specific properties?
- BreadcrumbList for navigation context?

**5. Entity Clarity (weight: medium)**
- Is the brand clearly defined in the first paragraph?
- Are services/products described with specific, verifiable facts?
- Is there a clear "who, what, where" on every page?

**6. AI Discovery Files (weight: medium)**
- Does public/llms.txt exist with page descriptions?
- Is there a sitemap.xml?
- Are meta descriptions concise and answer-oriented?

**7. Citation Readiness (weight: medium)**
- Are statistics, facts, and claims formatted for easy extraction?
- Are testimonials in <blockquote> with <cite> attribution?
- Are comparison tables used where appropriate?

OUTPUT FORMAT:

## AEO Analysis Report

### Overall AEO Score: X/10

### Per-Page Analysis
| Page | Structured Answers | Content Structure | FAQ | Schema | Entity Clarity | Score |
|------|-------------------|-------------------|-----|--------|---------------|-------|
(one row per page analyzed)

### What's Working Well
(bullet list of strengths)

### Critical Improvements Needed

#### 1. [Issue] — Impact: High/Medium
- **Pages affected:** list
- **Current state:** what's wrong
- **Fix:** specific actionable recommendation
- **Example:** show the exact content/markup to add

(repeat for each issue, prioritized by impact)

### AEO Quick Wins
(3-5 changes that would immediately improve AI-citability)

### Recommended Next Steps
1. Run \`/fix\` to apply structural improvements
2. Run \`/schema\` to add missing JSON-LD
3. Use \`/write FAQ for [topic]\` to create FAQ sections
4. Use \`/questions [topic]\` to find question keywords for FAQ content

IMPORTANT:
- This is an ANALYSIS only. Do NOT edit any files.
- Be specific — show exact examples of what to change.
- Focus on what AI engines need: clear, extractable, structured answers.
- Compare against AEO best practices, not just traditional SEO.`,
};

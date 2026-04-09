import type { CommandDefinition } from "../types.js";

export const keywordsCommand: CommandDefinition = {
  name: "keywords",
  description: "Generate 50 keyword ideas grouped by type and search intent",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "topic", description: "Topic or niche to research", required: true }],
  agentPrompt: `Act as an SEO expert. Generate a comprehensive keyword list for: $input.topic

Output exactly this structure:

## Keyword Research: $input.topic

### Short-tail Keywords (high volume, broad)
| # | Keyword | Intent |
|---|---------|--------|
(10 keywords)

### Long-tail Keywords (lower volume, specific)
| # | Keyword | Intent |
|---|---------|--------|
(20 keywords)

### Question-based Keywords (featured snippet opportunities)
| # | Keyword | Intent |
|---|---------|--------|
(20 keywords)

Intent types: Informational, Transactional, Navigational, Commercial

If the project has a live URL or brand name in your context, tailor keywords to that business.
Do NOT call any tools. This is a research output only.`,
};

export const buyerKeysCommand: CommandDefinition = {
  name: "buyerkeys",
  description: "Find 30 high-converting buyer-intent keywords",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "product", description: "Product or service to target", required: true }],
  agentPrompt: `Act as an SEO strategist. Find 30 high-converting keywords for: $input.product

## High-Intent Keywords: $input.product

### Buyer Intent Keywords
| # | Keyword | Intent Type | Buying Stage |
|---|---------|-------------|--------------|
(10 keywords — people ready to buy)

### Commercial Investigation Keywords
| # | Keyword | Intent Type | Buying Stage |
|---|---------|-------------|--------------|
(10 keywords — people comparing options)

### Pre-Purchase Research Keywords
| # | Keyword | Intent Type | Buying Stage |
|---|---------|-------------|--------------|
(10 keywords — people researching before buying)

Buying stages: Awareness, Consideration, Decision
If the project has brand context, tailor to that business.
Do NOT call any tools. Research output only.`,
};

export const programmaticCommand: CommandDefinition = {
  name: "programmatic",
  description: "Generate scalable keyword patterns for programmatic SEO",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "niche", description: "Niche to generate patterns for", required: true }],
  agentPrompt: `Act as a programmatic SEO expert. Generate scalable keyword patterns for: $input.niche

## Programmatic SEO Patterns: $input.niche

### Keyword Formulas
| # | Formula | Example | Estimated Pages |
|---|---------|---------|-----------------|
(10 formulas like "best [product] for [audience]", "[service] in [city]", etc.)

### Example Keywords (from the formulas above)
| # | Keyword | Formula Used | Search Intent |
|---|---------|--------------|---------------|
(50 example keywords using the formulas)

### Recommended Page Template Structure
- URL pattern: /[formula-slug]/
- Title pattern: [Keyword] — [Brand]
- H1 pattern: [Keyword]
- Content sections to include

These patterns should be usable to create hundreds of pages programmatically.
Do NOT call any tools. Research output only.`,
};

export const gapsCommand: CommandDefinition = {
  name: "gaps",
  description: "Find keyword gaps and opportunities vs a competitor",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "competitor", description: "Competitor URL or name", required: true }],
  agentPrompt: `Act as an SEO analyst. Analyze keyword opportunities against: $input.competitor

## Keyword Gap Analysis vs $input.competitor

### Likely Competitor Keywords (what they probably target)
| # | Keyword | Difficulty | Our Opportunity |
|---|---------|------------|-----------------|
(10 keywords)

### Keyword Gaps (topics they cover that we don't)
| # | Keyword | Why It Matters | Content Type Needed |
|---|---------|----------------|---------------------|
(10 keywords)

### Quick Win Opportunities (low competition, high relevance)
| # | Keyword | Estimated Difficulty | Suggested Content |
|---|---------|---------------------|-------------------|
(10 keywords we can rank for quickly)

### Recommended Actions
1. (prioritized list of content to create)

Focus on practical opportunities, not theory.
If the project has brand/site context, use it to identify relevant gaps.
Do NOT call any tools. Research output only.`,
};

export const clustersCommand: CommandDefinition = {
  name: "clusters",
  description: "Create a topical authority map with pillar topics and clusters",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "niche", description: "Niche to build topical authority in", required: true }],
  agentPrompt: `Act as an SEO content strategist. Create a topical authority map for: $input.niche

## Topical Authority Map: $input.niche

For each of the 10 pillar topics below, provide 5 supporting cluster keywords and internal linking suggestions.

### Pillar 1: [Topic Name]
**Pillar page:** /[slug]/ — [title]
| # | Cluster Keyword | Content Type | Links To |
|---|----------------|--------------|----------|
(5 supporting keywords)

(Repeat for all 10 pillars)

### Internal Linking Strategy
- How pillar pages link to clusters
- How clusters cross-link
- Hub-and-spoke structure recommendations

### Implementation Priority
| Priority | Pillar | Reason | Estimated Pages |
|----------|--------|--------|-----------------|
(ranked by impact)

Structure this for long-term SEO growth and topical dominance.
If the project has existing content, avoid duplicating topics.
Do NOT call any tools. Research output only.`,
};

export const localKeysCommand: CommandDefinition = {
  name: "localkeys",
  description: "Generate local SEO keyword ideas for a business and location",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [
    { name: "business", description: "Business type (e.g., 'plumber', 'IT services')", required: true },
  ],
  agentPrompt: `Act as a local SEO expert. Generate keyword ideas for: $input.business

If the project has a location in its context (from seo.md, facts, or brand info), use that. Otherwise use the location mentioned in the query.

## Local SEO Keywords: $input.business

### "Near Me" Keywords
| # | Keyword | Search Intent | Priority |
|---|---------|---------------|----------|
(10 keywords)

### Service-Based Keywords
| # | Keyword | Search Intent | Priority |
|---|---------|---------------|----------|
(15 keywords)

### Long-Tail Local Keywords
| # | Keyword | Search Intent | Priority |
|---|---------|---------------|----------|
(15 keywords)

### Local Content Ideas
| # | Page/Post Title | Target Keyword | Type |
|---|----------------|----------------|------|
(5 content pieces that can bring local leads)

Focus on keywords that drive leads, not just traffic.
Do NOT call any tools. Research output only.`,
};

export const trendingCommand: CommandDefinition = {
  name: "trending",
  description: "Find emerging and trending keyword opportunities",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "topic", description: "Topic to find trends for", required: true }],
  agentPrompt: `Act as a modern SEO strategist. Find trending and emerging keyword ideas for: $input.topic

## Emerging Keywords & Trends: $input.topic

### Low-Competition Keywords (rank quickly)
| # | Keyword | Why It's Emerging | Platform |
|---|---------|-------------------|----------|
(10 keywords)

### Rising Topics (gaining traction before high volume)
| # | Topic | Signal | Content Format |
|---|-------|--------|----------------|
(10 topics)

### Cross-Platform Opportunities
| # | Keyword/Topic | Best Platform | Content Type |
|---|--------------|---------------|--------------|
(10 ideas for Google, YouTube, LinkedIn, social)

### Content Calendar Suggestions
| Month | Topic | Format | Target Keyword |
|-------|-------|--------|----------------|
(6-month plan)

Think beyond traditional keyword tools. Consider industry shifts, new technology, regulatory changes.
Do NOT call any tools. Research output only.`,
};

export const questionsCommand: CommandDefinition = {
  name: "questions",
  description: "Find 30 question keywords for featured snippets and voice search",
  category: "seo",
  type: "agentic",
  readOnly: true,
  source: "built-in",
  args: [{ name: "topic", description: "Topic to find questions for", required: true }],
  agentPrompt: `Act as an SEO expert. Find 30 question-based keywords for: $input.topic

## Question Keywords: $input.topic

### "How" Questions (process/tutorial intent)
| # | Question | Snippet Format | Priority |
|---|----------|----------------|----------|
(10 questions)

### "What" Questions (definition/explanation intent)
| # | Question | Snippet Format | Priority |
|---|----------|----------------|----------|
(10 questions)

### "Why/When/Which" Questions (decision-making intent)
| # | Question | Snippet Format | Priority |
|---|----------|----------------|----------|
(10 questions)

Snippet formats: Paragraph, List, Table, Video

### Featured Snippet Strategy
For each high-priority question, suggest:
- Ideal answer length (40-60 words for paragraph snippets)
- Content structure (H2 with question, immediate answer below)
- Schema markup type (FAQPage, HowTo)

Keep questions natural and conversational (voice search friendly).
Do NOT call any tools. Research output only.`,
};

export function getKeywordCommands(): CommandDefinition[] {
  return [
    keywordsCommand,
    buyerKeysCommand,
    programmaticCommand,
    gapsCommand,
    clustersCommand,
    localKeysCommand,
    trendingCommand,
    questionsCommand,
  ];
}

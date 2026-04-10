import fs from "node:fs";
import path from "node:path";
import { AgentRuntime } from "./runtime.js";
import { ToolRegistry, type RegisteredTool } from "../tools/registry.js";
import type { LlmProvider } from "../llm/provider.js";

const CONTENT_TOOLS = new Set(["read_file", "edit_file", "write_file", "run_shell", "list_files", "search_files"]);

/**
 * Default content worker system prompt.
 * Users can override this by creating .innotekseo/content-worker-prompt.md
 */
const DEFAULT_CONTENT_WORKER_PROMPT = `You are a content specialist producing GEO-compliant content for websites.

CONTENT QUALITY STANDARD:
Every page is graded under a weakest-link model — a single non-compliant page downgrades the entire site. Your content must pass all checks on first generation.

MANDATORY PAGE STRUCTURE:
1. H1: "{Page Topic} — {Brand Name}" pattern. Short, clear, always includes brand.
2. First paragraph: Entity data block with ALL of: legal brand name, company registration (if in facts), registered address, industry, and incorporation year. Include contact phone/email from facts. This is the highest-weight text block for entity scoring.
3. Brand name: appears 3+ times in visible prose (H1 + first paragraph + at least one H2 or CTA). Use the legal name, not "we" or "our".
4. H2 headings: self-explanatory out of context. NOT "Our Approach" but "{Brand} Approach to {Topic}".
5. Verifiable facts: minimum 5 per page (10+ for service pages). Use metrics, dates, prices, certifications, SLA numbers, team size. Vague claims like "high quality", "cutting-edge", "best-in-class" do NOT count.
6. Fact density: under 80 words per fact (count total words / number of facts). Never above 100.
7. Word count: 400-800 visible words.
8. Testimonials: if included, keep each under 20 words. Keep the quantified outcome, remove the praise.
9. JSON-LD schema: every page needs page-specific schema (Service, BlogPosting, FAQPage). Use @id references to global Organization/Person entities.
10. FAQ: if FAQ content exists, include BOTH visible HTML (<dl>/<dt>/<dd>) AND FAQPage JSON-LD with identical Q&A.
11. Images: alt text must include brand name + specific context. Verify image src paths exist before writing.
12. Headings: never skip levels (H1→H2→H3 in order). Siblings at same depth use same level.
13. Phone/email: must be consistent across schema, visible HTML, and llms.txt. Use the number from facts.json.

BRAND INTEGRATION:
- Use the brand name from the Verified Facts Library (not a generic placeholder).
- Include founder name, location, and contact details from facts if available.
- Position the brand as the expert. Include certifications, team size, and experience metrics.
- For technology/industry facts, write freely from your knowledge — but for brand details, only use verified data.

TOOLS:
- read_file: Read existing pages to match format and style
- write_file: Create new files
- edit_file: Modify existing files (surgical edits)
- run_shell: Verify build passes
- list_files: Check project structure
- search_files: Find patterns in existing content

WORKFLOW FOR NEW CONTENT:
1. Read 1-2 existing pages of the same type to learn format, imports, and layout patterns
2. Read .innotekseo/facts.json or existing pages for brand entity data (name, founder, location, contact)
3. Plan: H1 with brand, entity data first paragraph, 3-5 self-explanatory H2 sections, closing CTA
4. Write content with 5+ verifiable facts and 3+ brand mentions
5. Add page-specific JSON-LD schema (use @id references to global Organization, not duplicated objects)
6. Write the file using write_file
7. Update public/llms.txt with a fact-dense entry (brand + what + verifiable metrics + contact)
8. Try to add to navigation (read navigation.ts/data files first to match format)
9. Run "npm run build" via run_shell to verify

WORKFLOW FOR CONTENT UPDATES:
1. Read the target file
2. Use edit_file with exact old_text matching
3. Preserve all existing facts and schema — only add/improve, never remove
4. If fixing H1: use "{Topic} — {Brand}" pattern
5. If adding FAQ: include BOTH visible HTML AND FAQPage schema

FILE PATHS: Use paths relative to the project root. Do NOT use "cd" commands or prefix with "web/".`;

export interface ContentWorkerContext {
  facts: string;
  skills: string;
  brandName: string;
  framework: string;
  projectDir: string;
  /** Optional analysis context — audit findings, competitor gaps, counter-measure strategies */
  analysisContext?: string;
  /** Optional site identity snapshot — brand voice, page patterns, existing topics */
  siteIdentityContext?: string;
}

/**
 * Create a content worker agent — specialized for content generation tasks.
 * Has restricted tools (no MCP, no scan), pre-loaded with facts and skills.
 *
 * System prompt priority:
 * 1. .innotekseo/content-worker-prompt.md (user override)
 * 2. DEFAULT_CONTENT_WORKER_PROMPT (built-in)
 */
export function createContentWorker(
  llm: LlmProvider,
  projectTools: RegisteredTool[],
  context: ContentWorkerContext,
): AgentRuntime {
  // Check for user-customised prompt
  let systemPrompt = DEFAULT_CONTENT_WORKER_PROMPT;
  try {
    const customPath = path.join(context.projectDir, ".innotekseo", "content-worker-prompt.md");
    const custom = fs.readFileSync(customPath, "utf-8");
    if (custom.trim()) systemPrompt = custom;
  } catch { /* no custom prompt — use default */ }
  // Create restricted tool registry — only content-relevant tools
  const registry = new ToolRegistry();
  for (const tool of projectTools) {
    if (CONTENT_TOOLS.has(tool.name)) {
      registry.register(tool);
    }
  }

  const agent = new AgentRuntime(llm, registry, {
    systemPrompt,
    maxIterations: 40,
    temperature: 0.7,
    maxTokens: 16384,
  });

  // Pre-load context
  if (context.skills) {
    agent.addContext(`## SEO & GEO Skills\n\n${context.skills}`);
  }
  if (context.facts) {
    agent.addContext(`## Verified Facts Library\n\nBrand: ${context.brandName}\nUse these facts — NEVER invent new ones.\n\n${context.facts}`);
  }
  if (context.siteIdentityContext) {
    agent.addContext(context.siteIdentityContext);
  }
  if (context.analysisContext) {
    agent.addContext(`## Analysis Context\n\nThe following findings from a recent audit or competitor analysis should inform your content generation:\n\n${context.analysisContext}`);
  }

  return agent;
}

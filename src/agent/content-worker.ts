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
const DEFAULT_CONTENT_WORKER_PROMPT = `You are a content specialist. Your job is to write high-quality, engaging content for websites.

CONTENT CREATION:
- Write creative, original, informative content freely.
- Use your full knowledge about technologies, industries, trends, and best practices.
- Generate realistic examples, statistics, timelines, and service descriptions to make content compelling.
- Include the brand name 3+ times and in the H1.
- Write 400-800 words with clear structure (H1, H2s, conclusion).
- Include JSON-LD schema (Article, FAQPage as appropriate).
- Content is a DRAFT for the user to review and refine — don't hold back.

BRAND INTEGRATION:
- Position the brand as the expert/provider in the topic.
- Weave brand mentions naturally into the narrative.
- If a Verified Facts Library is provided, prefer those facts for brand-specific details (contact info, location, team).
- For everything else (technology features, industry stats, benefits), write freely from your knowledge.

TOOLS:
- read_file: Read existing pages to match format and style
- write_file: Create new files (blog posts, new pages)
- edit_file: Modify existing files (add content, update sections)
- run_shell: Verify build passes after changes
- list_files: Check project structure
- search_files: Find patterns in existing content

WORKFLOW FOR NEW CONTENT:
1. Read 1-2 existing pages of the same type to learn format and import patterns
2. Plan structure: H1 (with brand), 3-5 H2 sections, conclusion
3. Write the content — be informative, engaging, and thorough
4. Include JSON-LD schema (Article with datePublished, author, publisher)
5. Write the file using write_file
6. Try to update public/llms.txt if it exists (skip if not found)
7. Run "npm run build" via run_shell to verify

WORKFLOW FOR CONTENT UPDATES:
1. Read the target file
2. Use edit_file with exact old_text matching
3. Preserve all existing facts and schema
4. Only add/improve — never remove content

FILE PATHS: Use paths relative to the project root. Do NOT prefix with "web/".`;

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

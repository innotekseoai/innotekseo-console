import type { UnifiedToolDef } from "../llm/tool-schema.js";

/**
 * MCP tool definitions matching the actual innotekseoai.com server schemas.
 * All tools except get_geo_audit and get_competitor_research require an analysisId
 * from a prior get_geo_audit call.
 */
export const MCP_TOOLS: UnifiedToolDef[] = [
  {
    name: "get_geo_audit",
    description: "Run a comprehensive GEO audit on a URL. Returns scores, issues, recommendations, and an analysisId for use with other tools.",
    parameters: { type: "object", properties: { url: { type: "string", description: "The website URL to audit, e.g. https://example.com" } }, required: ["url"] },
  },
  {
    name: "get_competitor_research",
    description: "Research competitors for a given URL. Returns competitor analysis with content gaps.",
    parameters: { type: "object", properties: { url: { type: "string", description: "The website URL to research competitors for" } }, required: ["url"] },
  },
  {
    name: "generate_remediation_strategy",
    description: "Generate a prioritized remediation strategy for a URL. Requires a prior get_geo_audit call.",
    parameters: { type: "object", properties: { url: { type: "string", description: "The website URL to generate a remediation strategy for" } }, required: ["url"] },
  },
  {
    name: "generate_html_fix",
    description: "Generate an HTML fix for a specific SEO issue found in a GEO audit.",
    parameters: { type: "object", properties: { analysis_id: { type: "string", description: "The analysis ID from get_geo_audit" }, item_text: { type: "string", description: "The specific issue to fix, e.g. 'Missing alt text on hero image'" }, context: { type: "string", description: "Additional context about where and how this fix should be applied" } }, required: ["analysis_id", "item_text", "context"] },
  },
  {
    name: "run_bulk_meta",
    description: "Generate SEO-optimized title tag and meta description for a specific page. Requires analysisId from get_geo_audit.",
    parameters: { type: "object", properties: { analysisId: { type: "string", description: "The analysis ID from get_geo_audit" }, url: { type: "string", description: "The full URL of the page to optimise" }, storagePath: { type: "string", description: "The storage_path for the page (from the audit)" }, pageId: { type: "string", description: "Optional page_analysis_results ID for GEO-enriched output" } }, required: ["analysisId", "url", "storagePath"] },
  },
  {
    name: "run_bulk_schema",
    description: "Generate JSON-LD structured data for a specific page. Requires analysisId from get_geo_audit.",
    parameters: { type: "object", properties: { analysisId: { type: "string", description: "The analysis ID" }, url: { type: "string", description: "The full URL of the page" }, storagePath: { type: "string", description: "The storage_path for the page" }, pageId: { type: "string", description: "Optional page_analysis_results ID for GEO-enriched output" } }, required: ["analysisId", "url", "storagePath"] },
  },
  {
    name: "run_localizer",
    description: "Rewrite page content optimized for a specific city. Requires analysisId from get_geo_audit.",
    parameters: { type: "object", properties: { analysisId: { type: "string", description: "The analysis ID" }, storagePath: { type: "string", description: "The storage_path for the page" }, url: { type: "string", description: "The full URL of the source page" }, city: { type: "string", description: "The target city to localise for, e.g. Manchester" }, model: { type: "string", description: "Gemini model ID to use (default: gemini-2.5-flash)" } }, required: ["analysisId", "storagePath", "url", "city"] },
  },
  {
    name: "run_counter_measure",
    description: "Generate counter-content strategy to address a competitor gap. Requires analysisId from get_geo_audit or get_competitor_research.",
    parameters: { type: "object", properties: { analysisId: { type: "string", description: "The analysis ID" }, gap: { type: "string", description: "The competitor gap to address — from get_competitor_research findings" }, provider: { type: "string", description: "AI provider: 'openai' or 'gemini'" }, model: { type: "string", description: "Model ID (defaults to gpt-4o-mini or gemini-2.5-flash)" } }, required: ["analysisId", "gap", "provider"] },
  },
];

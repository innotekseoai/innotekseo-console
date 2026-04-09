import { describe, it, expect } from "vitest";
import { McpClientWrapper } from "../../src/mcp/client.js";
import { MCP_TOOLS } from "../../src/mcp/tools.js";

describe("MCP Tools Definition", () => {
  it("defines all 8 InnotekSEO MCP tools", () => {
    expect(MCP_TOOLS).toHaveLength(8);
    const names = MCP_TOOLS.map((t) => t.name);
    expect(names).toContain("get_geo_audit");
    expect(names).toContain("generate_remediation_strategy");
    expect(names).toContain("generate_html_fix");
    expect(names).toContain("run_bulk_meta");
    expect(names).toContain("run_bulk_schema");
    expect(names).toContain("run_localizer");
    expect(names).toContain("get_competitor_research");
    expect(names).toContain("run_counter_measure");
  });

  it("each tool has name, description, and parameters", () => {
    for (const tool of MCP_TOOLS) {
      expect(tool.name).toBeTruthy();
      expect(tool.description).toBeTruthy();
      expect(tool.parameters).toBeDefined();
      expect(tool.parameters.type).toBe("object");
    }
  });
});

describe("McpClientWrapper", () => {
  it("creates an instance with server URL and API key", () => {
    const client = new McpClientWrapper("https://mcp.innotekseoai.com/sse", "enterprise-key-123");
    expect(client).toBeDefined();
    expect(client.isConnected()).toBe(false);
  });

  it("returns tool definitions without connecting", () => {
    const client = new McpClientWrapper("https://mcp.innotekseoai.com/sse", "enterprise-key-123");
    const tools = client.getToolDefinitions();
    expect(tools).toHaveLength(8);
    expect(tools[0]!.name).toBe("get_geo_audit");
  });
});

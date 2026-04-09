import { describe, it, expect } from "vitest";
import type {
  CommandDefinition,
  WorkflowStep,
  ArgDefinition,
  CommandResult,
  CommandCategory,
  CommandType,
} from "../../src/commands/types.js";

describe("Command types", () => {
  it("defines a simple command", () => {
    const cmd: CommandDefinition = {
      name: "scan",
      description: "Scan the project",
      category: "analysis",
      type: "simple",
      tool: "scan_project",
    };
    expect(cmd.type).toBe("simple");
    expect(cmd.tool).toBe("scan_project");
    expect(cmd.args).toBeUndefined();
  });

  it("defines a workflow command with steps", () => {
    const cmd: CommandDefinition = {
      name: "audit",
      description: "Full GEO audit",
      category: "seo",
      type: "workflow",
      workflow: [
        { tool: "scan_project", description: "Scanning project" },
        {
          tool: "mcp:get_geo_audit",
          args: { url: "$project.liveUrl" },
          description: "Running audit",
        },
        {
          tool: "mcp:generate_remediation_strategy",
          args: { auditResultJson: "$prev" },
          description: "Generating strategy",
          optional: true,
        },
      ],
    };
    expect(cmd.type).toBe("workflow");
    expect(cmd.workflow).toHaveLength(3);
    expect(cmd.workflow![2]!.optional).toBe(true);
  });

  it("defines an agentic command with prompt template", () => {
    const cmd: CommandDefinition = {
      name: "fix",
      description: "Fix audit issues",
      category: "seo",
      type: "agentic",
      args: [
        { name: "target", description: "Page to fix", required: false, default: "all" },
      ],
      agentPrompt:
        "Fix the SEO issues on $input.target using the audit results. Use generate_html_fix to produce corrected HTML.",
    };
    expect(cmd.type).toBe("agentic");
    expect(cmd.args).toHaveLength(1);
    expect(cmd.args![0]!.default).toBe("all");
  });

  it("defines a CommandResult for success", () => {
    const result: CommandResult = {
      success: true,
      data: { pages: 5, issues: 12 },
    };
    expect(result.success).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it("defines a CommandResult for failure", () => {
    const result: CommandResult = {
      success: false,
      error: "Tool not found: nonexistent_tool",
    };
    expect(result.success).toBe(false);
    expect(result.data).toBeUndefined();
  });

  it("enforces valid category values via type", () => {
    const categories: CommandCategory[] = ["seo", "content", "analysis", "custom"];
    expect(categories).toHaveLength(4);
  });

  it("enforces valid type values via type", () => {
    const types: CommandType[] = ["simple", "workflow", "agentic"];
    expect(types).toHaveLength(3);
  });
});

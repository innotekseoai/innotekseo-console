import { describe, it, expect, vi, beforeEach } from "vitest";
import { CommandExecutor, type ExecutorDeps } from "../../src/commands/executor.js";
import type { CommandDefinition, CommandResult } from "../../src/commands/types.js";
import { ToolRegistry } from "../../src/tools/registry.js";
import type { AgentRuntime } from "../../src/agent/runtime.js";

function createMockToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register({
    name: "scan_project",
    description: "Scan project",
    parameters: { type: "object", properties: {} },
    source: "local",
    requiresApproval: false,
    handler: vi.fn().mockResolvedValue({ pages: 3, posts: 1, issues: 5 }),
  });
  registry.register({
    name: "mcp:get_geo_audit",
    description: "GEO audit",
    parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
    source: "mcp",
    requiresApproval: false,
    handler: vi.fn().mockResolvedValue({ score: 72, issues: ["missing schema", "no meta"] }),
  });
  registry.register({
    name: "mcp:generate_remediation_strategy",
    description: "Remediation",
    parameters: { type: "object", properties: { auditResultJson: { type: "string" } }, required: ["auditResultJson"] },
    source: "mcp",
    requiresApproval: false,
    handler: vi.fn().mockResolvedValue({ fixes: ["add schema", "add meta"] }),
  });
  return registry;
}

function createMockAgentRuntime(): AgentRuntime {
  return {
    run: vi.fn().mockImplementation(async (_msg: string, callbacks: { onText: (t: string) => void; onDone: () => void }) => {
      callbacks.onText("Fixed the homepage SEO issues.");
      callbacks.onDone();
    }),
    reset: vi.fn(),
    addContext: vi.fn(),
  } as unknown as AgentRuntime;
}

describe("CommandExecutor", () => {
  let toolRegistry: ToolRegistry;
  let agentRuntime: AgentRuntime;
  let executor: CommandExecutor;

  beforeEach(() => {
    toolRegistry = createMockToolRegistry();
    agentRuntime = createMockAgentRuntime();
    const deps: ExecutorDeps = {
      toolRegistry,
      agentRuntime,
      projectConfig: { liveUrl: "https://example.com", name: "Test Site" },
    };
    executor = new CommandExecutor(deps);
  });

  describe("simple commands", () => {
    const scanCmd: CommandDefinition = {
      name: "scan",
      description: "Scan project",
      category: "analysis",
      type: "simple",
      tool: "scan_project",
    };

    it("executes a simple command", async () => {
      const result = await executor.execute(scanCmd, {});
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ pages: 3, posts: 1, issues: 5 });
    });

    it("fails when tool is missing from definition", async () => {
      const bad: CommandDefinition = { ...scanCmd, tool: undefined };
      const result = await executor.execute(bad, {});
      expect(result.success).toBe(false);
      expect(result.error).toContain("no tool specified");
    });

    it("fails when tool not found in registry", async () => {
      const bad: CommandDefinition = { ...scanCmd, tool: "nonexistent" };
      const result = await executor.execute(bad, {});
      expect(result.success).toBe(false);
      expect(result.error).toContain("Tool not found");
    });

    it("passes substituted toolArgs", async () => {
      const cmd: CommandDefinition = {
        name: "audit-url",
        description: "Audit a URL",
        category: "seo",
        type: "simple",
        tool: "mcp:get_geo_audit",
        toolArgs: { url: "$project.liveUrl" },
      };
      const result = await executor.execute(cmd, {});
      expect(result.success).toBe(true);
      const handler = toolRegistry.get("mcp:get_geo_audit")!.handler as ReturnType<typeof vi.fn>;
      expect(handler).toHaveBeenCalledWith({ url: "https://example.com" });
    });
  });

  describe("workflow commands", () => {
    const auditCmd: CommandDefinition = {
      name: "audit",
      description: "Full audit",
      category: "seo",
      type: "workflow",
      workflow: [
        { tool: "scan_project", description: "Scanning" },
        { tool: "mcp:get_geo_audit", args: { url: "$project.liveUrl" }, description: "Auditing" },
        { tool: "mcp:generate_remediation_strategy", args: { auditResultJson: "$prev" }, description: "Strategy" },
      ],
    };

    it("executes all workflow steps in sequence", async () => {
      const result = await executor.execute(auditCmd, {});
      expect(result.success).toBe(true);
      expect(result.stepResults).toHaveLength(3);
      expect(result.stepResults![0]!.tool).toBe("scan_project");
      expect(result.stepResults![1]!.tool).toBe("mcp:get_geo_audit");
      expect(result.stepResults![2]!.tool).toBe("mcp:generate_remediation_strategy");
    });

    it("passes $prev from one step to the next", async () => {
      await executor.execute(auditCmd, {});
      const handler = toolRegistry.get("mcp:generate_remediation_strategy")!.handler as ReturnType<typeof vi.fn>;
      const calledArgs = handler.mock.calls[0]![0] as Record<string, unknown>;
      expect(calledArgs.auditResultJson).toBe(
        JSON.stringify({ score: 72, issues: ["missing schema", "no meta"] }),
      );
    });

    it("returns final step data as result.data", async () => {
      const result = await executor.execute(auditCmd, {});
      expect(result.data).toEqual({ fixes: ["add schema", "add meta"] });
    });

    it("stops on error for required steps", async () => {
      const badCmd: CommandDefinition = {
        name: "bad-workflow",
        description: "Fails",
        category: "analysis",
        type: "workflow",
        workflow: [
          { tool: "nonexistent_tool", description: "Will fail" },
          { tool: "scan_project", description: "Should not run" },
        ],
      };
      const result = await executor.execute(badCmd, {});
      expect(result.success).toBe(false);
      expect(result.stepResults).toHaveLength(1);
    });

    it("skips optional steps on error and continues", async () => {
      const cmd: CommandDefinition = {
        name: "optional-workflow",
        description: "Optional step",
        category: "analysis",
        type: "workflow",
        workflow: [
          { tool: "nonexistent_tool", description: "Optional fail", optional: true },
          { tool: "scan_project", description: "Should still run" },
        ],
      };
      const result = await executor.execute(cmd, {});
      expect(result.success).toBe(true);
      expect(result.stepResults).toHaveLength(2);
      expect(result.stepResults![0]!.skipped).toBe(true);
      expect(result.stepResults![1]!.isError).toBe(false);
    });

    it("fails when workflow has no steps", async () => {
      const cmd: CommandDefinition = {
        name: "empty",
        description: "Empty",
        category: "analysis",
        type: "workflow",
        workflow: [],
      };
      const result = await executor.execute(cmd, {});
      expect(result.success).toBe(false);
      expect(result.error).toContain("no workflow steps");
    });
  });

  describe("agentic commands", () => {
    const fixCmd: CommandDefinition = {
      name: "fix",
      description: "Fix issues",
      category: "seo",
      type: "agentic",
      args: [{ name: "target", description: "Page to fix", required: false, default: "all" }],
      agentPrompt: "Fix SEO issues on $input.target for $project.name.",
    };

    it("executes an agentic command via AgentRuntime", async () => {
      const result = await executor.execute(fixCmd, { target: "homepage" });
      expect(result.success).toBe(true);
      expect(result.data).toBe("Fixed the homepage SEO issues.");
      expect(agentRuntime.run).toHaveBeenCalledWith(
        "Fix SEO issues on homepage for Test Site.",
        expect.any(Object),
      );
    });

    it("uses default arg values when not provided", async () => {
      const result = await executor.execute(fixCmd, {});
      expect(result.success).toBe(true);
      expect(agentRuntime.run).toHaveBeenCalledWith(
        "Fix SEO issues on all for Test Site.",
        expect.any(Object),
      );
    });

    it("fails when agentPrompt is missing", async () => {
      const bad: CommandDefinition = { ...fixCmd, agentPrompt: undefined };
      const result = await executor.execute(bad, {});
      expect(result.success).toBe(false);
      expect(result.error).toContain("no agentPrompt");
    });

    it("fails when agentRuntime is not available", async () => {
      const noAgentExecutor = new CommandExecutor({
        toolRegistry,
        agentRuntime: null,
        projectConfig: {},
      });
      const result = await noAgentExecutor.execute(fixCmd, { target: "homepage" });
      expect(result.success).toBe(false);
      expect(result.error).toContain("Agent runtime not available");
    });
  });

  describe("callbacks", () => {
    it("calls onStepStart/onStepComplete for workflow steps", async () => {
      const onStepStart = vi.fn();
      const onStepComplete = vi.fn();
      const cmd: CommandDefinition = {
        name: "audit",
        description: "Audit",
        category: "seo",
        type: "workflow",
        workflow: [
          { tool: "scan_project", description: "Scanning" },
          { tool: "mcp:get_geo_audit", args: { url: "$project.liveUrl" }, description: "Auditing" },
        ],
      };
      await executor.execute(cmd, {}, { onStepStart, onStepComplete });
      expect(onStepStart).toHaveBeenCalledTimes(2);
      expect(onStepComplete).toHaveBeenCalledTimes(2);
      expect(onStepStart).toHaveBeenCalledWith(0, "Scanning");
      expect(onStepComplete).toHaveBeenCalledWith(0, expect.objectContaining({ tool: "scan_project" }));
    });
  });
});

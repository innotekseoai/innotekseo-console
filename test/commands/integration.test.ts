import { describe, it, expect, vi, beforeEach } from "vitest";
import { CommandRegistry } from "../../src/commands/registry.js";
import { CommandExecutor, type ExecutorDeps } from "../../src/commands/executor.js";
import { getBuiltInCommands } from "../../src/commands/built-in/index.js";
import { ToolRegistry } from "../../src/tools/registry.js";
import type { AgentRuntime } from "../../src/agent/runtime.js";
import type { CommandResult } from "../../src/commands/types.js";

function createMockToolRegistry(): ToolRegistry {
  const registry = new ToolRegistry();
  registry.register({
    name: "scan_project",
    description: "Scan project",
    parameters: { type: "object", properties: {} },
    source: "local",
    requiresApproval: false,
    handler: vi.fn().mockResolvedValue({ pages: 5, posts: 2, issues: 8 }),
  });
  registry.register({
    name: "mcp:get_geo_audit",
    description: "GEO audit",
    parameters: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
    source: "mcp",
    requiresApproval: false,
    handler: vi.fn().mockResolvedValue({ score: 65, issues: ["no schema", "missing meta"] }),
  });
  registry.register({
    name: "mcp:generate_remediation_strategy",
    description: "Remediation strategy",
    parameters: { type: "object", properties: { auditResultJson: { type: "string" } }, required: ["auditResultJson"] },
    source: "mcp",
    requiresApproval: false,
    handler: vi.fn().mockResolvedValue({ fixes: ["add schema", "fix meta"], priority: "high" }),
  });
  return registry;
}

function createMockAgentRuntime(): AgentRuntime {
  return {
    run: vi.fn().mockImplementation(async (_msg: string, callbacks: { onText: (t: string) => void; onDone: () => void }) => {
      callbacks.onText("Done fixing.");
      callbacks.onDone();
    }),
    reset: vi.fn(),
    addContext: vi.fn(),
  } as unknown as AgentRuntime;
}

describe("Command system integration", () => {
  let cmdRegistry: CommandRegistry;
  let toolRegistry: ToolRegistry;
  let agentRuntime: AgentRuntime;
  let executor: CommandExecutor;

  beforeEach(() => {
    cmdRegistry = new CommandRegistry();
    toolRegistry = createMockToolRegistry();
    agentRuntime = createMockAgentRuntime();

    for (const cmd of getBuiltInCommands()) {
      cmdRegistry.register(cmd);
    }

    const deps: ExecutorDeps = {
      toolRegistry,
      agentRuntime,
      projectConfig: { liveUrl: "https://example.com", name: "Test" },
    };
    executor = new CommandExecutor(deps);
  });

  it("dispatches /scan as a simple command", async () => {
    const cmd = cmdRegistry.get("scan")!;
    const result = await executor.execute(cmd, {});
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ pages: 5, posts: 2, issues: 8 });
  });

  it("dispatches /audit as an agentic command", async () => {
    const cmd = cmdRegistry.get("audit")!;
    const result = await executor.execute(cmd, { target: "all" });
    expect(result.success).toBe(true);
    expect(result.data).toBe("Done fixing.");
  });

  it("dispatches /fix as an agentic command", async () => {
    const cmd = cmdRegistry.get("fix")!;
    const result = await executor.execute(cmd, { target: "homepage" });
    expect(result.success).toBe(true);
    expect(result.data).toBe("Done fixing.");
  });

  it("returns all 16 commands for the frontend palette", () => {
    const summaries = cmdRegistry.getSummaries();
    expect(summaries).toHaveLength(17);
    expect(summaries.every((s) => s.name && s.description && s.category)).toBe(true);
  });

  describe("handleUserCommand dispatch logic", () => {
    async function dispatchCommand(
      commandName: string,
      argsString: string | undefined,
    ): Promise<CommandResult> {
      const cmd = cmdRegistry.get(commandName);
      if (!cmd) {
        return { success: false, error: `Unknown command: /${commandName}` };
      }

      // Parse args string into key-value pairs
      const userArgs: Record<string, string> = {};
      if (argsString) {
        // Simple parsing: first word is positional arg for single-arg commands
        if (cmd.args && cmd.args.length === 1) {
          userArgs[cmd.args[0]!.name] = argsString.trim();
        } else if (argsString.includes("=")) {
          // key=value pairs
          for (const part of argsString.split(/\s+/)) {
            const eqIdx = part.indexOf("=");
            if (eqIdx > 0) {
              userArgs[part.slice(0, eqIdx)] = part.slice(eqIdx + 1);
            }
          }
        } else if (cmd.args && cmd.args.length > 0) {
          userArgs[cmd.args[0]!.name] = argsString.trim();
        }
      }

      return executor.execute(cmd, userArgs);
    }

    it("dispatches /scan with no args", async () => {
      const result = await dispatchCommand("scan", undefined);
      expect(result.success).toBe(true);
    });

    it("dispatches /fix homepage", async () => {
      const result = await dispatchCommand("fix", "homepage");
      expect(result.success).toBe(true);
      expect(agentRuntime.run).toHaveBeenCalledWith(
        expect.stringContaining("homepage"),
        expect.any(Object),
      );
    });

    it("returns error for unknown command", async () => {
      const result = await dispatchCommand("nonexistent", undefined);
      expect(result.success).toBe(false);
      expect(result.error).toContain("Unknown command");
    });
  });
});

import { describe, it, expect, beforeEach } from "vitest";
import { getBuiltInCommands } from "../../src/commands/built-in/index.js";
import type { CommandDefinition } from "../../src/commands/types.js";

describe("Built-in commands", () => {
  let commands: CommandDefinition[];

  beforeEach(() => {
    commands = getBuiltInCommands();
  });

  it("returns all 16 built-in commands", () => {
    expect(commands).toHaveLength(17);
  });

  it("includes all expected command names", () => {
    const names = commands.map((c) => c.name).sort();
    expect(names).toEqual([
      "aeo", "audit", "buyerkeys", "clusters", "competitor", "fix", "gaps",
      "keywords", "localize", "localkeys", "meta", "newBlog",
      "programmatic", "questions", "scan", "schema", "trending",
    ]);
  });

  it("all commands have source set to built-in", () => {
    for (const cmd of commands) {
      expect(cmd.source).toBe("built-in");
    }
  });

  describe("/scan", () => {
    it("is a simple command using scan_project tool", () => {
      const cmd = commands.find((c) => c.name === "scan")!;
      expect(cmd.type).toBe("simple");
      expect(cmd.tool).toBe("scan_project");
      expect(cmd.category).toBe("analysis");
    });
  });

  describe("/audit", () => {
    it("is an agentic command with a target arg", () => {
      const cmd = commands.find((c) => c.name === "audit")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.agentPrompt).toBeDefined();
      expect(cmd.args).toHaveLength(1);
      expect(cmd.args![0]!.name).toBe("target");
    });
  });

  describe("/fix", () => {
    it("is an agentic command with a target arg", () => {
      const cmd = commands.find((c) => c.name === "fix")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.agentPrompt).toBeDefined();
      expect(cmd.args).toHaveLength(1);
      expect(cmd.args![0]!.name).toBe("target");
    });
  });

  describe("/schema", () => {
    it("is an agentic command with a target arg", () => {
      const cmd = commands.find((c) => c.name === "schema")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.agentPrompt).toBeDefined();
      expect(cmd.args).toHaveLength(1);
      expect(cmd.args![0]!.name).toBe("target");
    });
  });

  describe("/meta", () => {
    it("is an agentic command with a target arg", () => {
      const cmd = commands.find((c) => c.name === "meta")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.agentPrompt).toBeDefined();
      expect(cmd.args).toHaveLength(1);
      expect(cmd.args![0]!.name).toBe("target");
    });
  });

  describe("/newBlog", () => {
    it("is an agentic command with topic and keywords args", () => {
      const cmd = commands.find((c) => c.name === "newBlog")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.args!.map((a) => a.name)).toContain("topic");
    });
  });

  describe("/localize", () => {
    it("is an agentic command with city and page args", () => {
      const cmd = commands.find((c) => c.name === "localize")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.agentPrompt).toBeDefined();
      expect(cmd.args!.map((a) => a.name)).toContain("city");
      expect(cmd.args!.map((a) => a.name)).toContain("page");
    });
  });

  describe("/competitor", () => {
    it("is an agentic command with a topic arg", () => {
      const cmd = commands.find((c) => c.name === "competitor")!;
      expect(cmd.type).toBe("agentic");
      expect(cmd.agentPrompt).toBeDefined();
      expect(cmd.args!.map((a) => a.name)).toContain("topic");
    });
  });
});

import { describe, it, expect, beforeEach } from "vitest";
import { CommandRegistry } from "../../src/commands/registry.js";
import type { CommandDefinition } from "../../src/commands/types.js";

function makeScanCmd(): CommandDefinition {
  return {
    name: "scan",
    description: "Scan the project",
    category: "analysis",
    type: "simple",
    tool: "scan_project",
  };
}

function makeAuditCmd(): CommandDefinition {
  return {
    name: "audit",
    description: "Full GEO audit",
    category: "seo",
    type: "workflow",
    workflow: [
      { tool: "scan_project", description: "Scanning" },
      { tool: "mcp:get_geo_audit", args: { url: "$project.liveUrl" }, description: "Auditing" },
    ],
  };
}

describe("CommandRegistry", () => {
  let registry: CommandRegistry;

  beforeEach(() => {
    registry = new CommandRegistry();
  });

  it("registers and retrieves a command", () => {
    registry.register(makeScanCmd());
    const cmd = registry.get("scan");
    expect(cmd).toBeDefined();
    expect(cmd!.name).toBe("scan");
    expect(cmd!.type).toBe("simple");
  });

  it("returns undefined for unknown command", () => {
    expect(registry.get("nonexistent")).toBeUndefined();
  });

  it("checks existence with has()", () => {
    registry.register(makeScanCmd());
    expect(registry.has("scan")).toBe(true);
    expect(registry.has("unknown")).toBe(false);
  });

  it("lists all registered commands", () => {
    registry.register(makeScanCmd());
    registry.register(makeAuditCmd());
    const all = registry.getAll();
    expect(all).toHaveLength(2);
    expect(all.map((c) => c.name).sort()).toEqual(["audit", "scan"]);
  });

  it("lists commands by category", () => {
    registry.register(makeScanCmd());
    registry.register(makeAuditCmd());
    const seo = registry.getByCategory("seo");
    expect(seo).toHaveLength(1);
    expect(seo[0]!.name).toBe("audit");
  });

  it("overwrites a command with the same name", () => {
    registry.register(makeScanCmd());
    const updated: CommandDefinition = {
      ...makeScanCmd(),
      description: "Updated scan",
    };
    registry.register(updated);
    expect(registry.get("scan")!.description).toBe("Updated scan");
    expect(registry.getAll()).toHaveLength(1);
  });

  it("removes a command", () => {
    registry.register(makeScanCmd());
    expect(registry.remove("scan")).toBe(true);
    expect(registry.has("scan")).toBe(false);
    expect(registry.remove("scan")).toBe(false);
  });

  it("returns command summaries for the frontend palette", () => {
    registry.register(makeScanCmd());
    registry.register(makeAuditCmd());
    const summaries = registry.getSummaries();
    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toEqual({
      name: "audit",
      description: "Full GEO audit",
      category: "seo",
      type: "workflow",
      args: undefined,
    });
  });
});

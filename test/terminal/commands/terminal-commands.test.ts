import { describe, it, expect } from "vitest";
import { getTerminalCommands } from "../../../src/terminal/commands/terminal-commands.js";

describe("Terminal commands", () => {
  const commands = getTerminalCommands();

  it("registers 16 terminal-specific commands", () => {
    expect(commands).toHaveLength(16);
  });

  it("includes all terminal commands", () => {
    const names = commands.map((c) => c.name).sort();
    expect(names).toEqual(["act", "bug", "compact", "connect", "exit", "help", "history", "model", "plan", "remember", "reset", "sessions", "settings", "startup", "status", "write"]);
  });

  it("all are marked as terminal source", () => {
    for (const cmd of commands) {
      expect(cmd.source).toBe("terminal");
    }
  });
});

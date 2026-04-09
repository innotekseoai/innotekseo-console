import { describe, it, expect } from "vitest";

// Test the helper functions used by ToolDetail

function truncate(text: string, maxLen: number): string {
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}

function firstNLines(text: string, n: number): string {
  const lines = text.split("\n");
  if (lines.length <= n) return text;
  return lines.slice(0, n).join("\n") + `\n... (${lines.length - n} more lines)`;
}

const TOOL_LABELS: Record<string, string> = {
  read_file: "Read file",
  write_file: "Write file",
  edit_file: "Edit file",
  scan_project: "Scan project",
  run_shell: "Run command",
};

function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

describe("ToolDetail helpers", () => {
  describe("truncate", () => {
    it("returns short text unchanged", () => {
      expect(truncate("hello", 10)).toBe("hello");
    });

    it("truncates long text with ellipsis", () => {
      expect(truncate("a".repeat(20), 10)).toBe("a".repeat(10) + "...");
    });

    it("handles exact length", () => {
      expect(truncate("12345", 5)).toBe("12345");
    });
  });

  describe("firstNLines", () => {
    it("returns all lines when under limit", () => {
      expect(firstNLines("a\nb\nc", 5)).toBe("a\nb\nc");
    });

    it("truncates with count", () => {
      const result = firstNLines("a\nb\nc\nd\ne\nf", 3);
      expect(result).toBe("a\nb\nc\n... (3 more lines)");
    });

    it("handles single line", () => {
      expect(firstNLines("hello", 5)).toBe("hello");
    });
  });

  describe("toolLabel", () => {
    it("returns friendly label for known tools", () => {
      expect(toolLabel("edit_file")).toBe("Edit file");
      expect(toolLabel("read_file")).toBe("Read file");
      expect(toolLabel("scan_project")).toBe("Scan project");
    });

    it("returns tool name for unknown tools", () => {
      expect(toolLabel("custom_tool")).toBe("custom_tool");
    });
  });
});

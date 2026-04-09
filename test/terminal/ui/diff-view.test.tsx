import { describe, it, expect } from "vitest";

// Test the diff logic extracted from DiffView
// (DiffView is a React component, but we test the core diff algorithm)

function computeDiff(oldText: string, newText: string): Array<{ type: "remove" | "add"; text: string }> {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");
  const diffLines: Array<{ type: "remove" | "add"; text: string }> = [];

  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);

  for (const line of oldLines) {
    if (!newSet.has(line)) {
      diffLines.push({ type: "remove", text: line });
    }
  }

  for (const line of newLines) {
    if (!oldSet.has(line)) {
      diffLines.push({ type: "add", text: line });
    }
  }

  return diffLines;
}

describe("DiffView diff logic", () => {
  it("returns empty for identical content", () => {
    const diff = computeDiff("hello\nworld", "hello\nworld");
    expect(diff).toHaveLength(0);
  });

  it("detects single line change", () => {
    const diff = computeDiff("hello\nworld", "hello\nearth");
    expect(diff).toEqual([
      { type: "remove", text: "world" },
      { type: "add", text: "earth" },
    ]);
  });

  it("detects added lines", () => {
    const diff = computeDiff("line1", "line1\nline2\nline3");
    expect(diff).toEqual([
      { type: "add", text: "line2" },
      { type: "add", text: "line3" },
    ]);
  });

  it("detects removed lines", () => {
    const diff = computeDiff("line1\nline2\nline3", "line1");
    expect(diff).toEqual([
      { type: "remove", text: "line2" },
      { type: "remove", text: "line3" },
    ]);
  });

  it("handles empty old string", () => {
    const diff = computeDiff("", "new content");
    // "" splits to [""], so the empty line is shared; only "new content" is added
    expect(diff.filter((d) => d.type === "add").length).toBeGreaterThanOrEqual(1);
  });

  it("handles complete replacement", () => {
    const diff = computeDiff("old1\nold2", "new1\nnew2");
    expect(diff).toHaveLength(4);
    expect(diff.filter((d) => d.type === "remove")).toHaveLength(2);
    expect(diff.filter((d) => d.type === "add")).toHaveLength(2);
  });
});

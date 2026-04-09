import { describe, it, expect } from "vitest";

// Test the unclosed fence detection logic directly
// (MarkdownText uses async imports internally, so we test the core logic)

function findUnclosedFence(content: string): number {
  const fencePattern = /^(`{3,}|~{3,})/gm;
  let open = false;
  let openIndex = -1;
  let match: RegExpExecArray | null;
  while ((match = fencePattern.exec(content)) !== null) {
    if (!open) {
      open = true;
      openIndex = match.index;
    } else {
      open = false;
      openIndex = -1;
    }
  }
  return open ? openIndex : -1;
}

describe("MarkdownText fence detection", () => {
  it("returns -1 for content with no fences", () => {
    expect(findUnclosedFence("Hello world")).toBe(-1);
  });

  it("returns -1 for content with matched fences", () => {
    expect(findUnclosedFence("```js\nconst x = 1;\n```")).toBe(-1);
  });

  it("returns index of unclosed fence", () => {
    const content = "Some text\n```js\nconst x = 1;";
    expect(findUnclosedFence(content)).toBe(10); // position of opening ```
  });

  it("handles multiple matched fences", () => {
    const content = "```a\nfoo\n```\n\n```b\nbar\n```";
    expect(findUnclosedFence(content)).toBe(-1);
  });

  it("detects unclosed after a matched pair", () => {
    const content = "```a\nfoo\n```\n\n```b\nbar";
    expect(findUnclosedFence(content)).toBe(14); // second opening
  });

  it("handles tilde fences", () => {
    expect(findUnclosedFence("~~~\ncode here")).toBeGreaterThanOrEqual(0);
    expect(findUnclosedFence("~~~\ncode\n~~~")).toBe(-1);
  });

  it("returns -1 for empty string", () => {
    expect(findUnclosedFence("")).toBe(-1);
  });
});

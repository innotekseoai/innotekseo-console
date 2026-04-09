import { describe, it, expect } from "vitest";
import type { TerminalMessage } from "../../../../src/terminal/stream-adapter.js";

// Test the windowing math directly (extracted from useViewport logic)

function makeMessages(count: number): TerminalMessage[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `msg-${i}`,
    role: "assistant" as const,
    content: `Message ${i}`,
    timestamp: Date.now(),
  }));
}

function computeWindow(total: number, windowSize: number, scrollOffset: number) {
  const endIdx = total - scrollOffset;
  const startIdx = Math.max(0, endIdx - windowSize);
  return {
    startIdx,
    endIdx,
    visibleCount: endIdx - startIdx,
    hiddenAbove: startIdx,
    hiddenBelow: scrollOffset,
    isAtBottom: scrollOffset === 0,
  };
}

describe("useViewport windowing math", () => {
  it("shows last N messages when at bottom", () => {
    const result = computeWindow(100, 50, 0);
    expect(result.startIdx).toBe(50);
    expect(result.endIdx).toBe(100);
    expect(result.visibleCount).toBe(50);
    expect(result.hiddenAbove).toBe(50);
    expect(result.hiddenBelow).toBe(0);
    expect(result.isAtBottom).toBe(true);
  });

  it("shows all messages when fewer than window size", () => {
    const result = computeWindow(10, 50, 0);
    expect(result.startIdx).toBe(0);
    expect(result.endIdx).toBe(10);
    expect(result.visibleCount).toBe(10);
    expect(result.hiddenAbove).toBe(0);
    expect(result.hiddenBelow).toBe(0);
  });

  it("scrolling up reveals older messages", () => {
    const result = computeWindow(100, 50, 20);
    expect(result.startIdx).toBe(30);
    expect(result.endIdx).toBe(80);
    expect(result.hiddenAbove).toBe(30);
    expect(result.hiddenBelow).toBe(20);
    expect(result.isAtBottom).toBe(false);
  });

  it("scrolling to top shows first messages", () => {
    // scrollOffset = total - windowSize = 50 means we're at the very top
    const result = computeWindow(100, 50, 50);
    expect(result.startIdx).toBe(0);
    expect(result.endIdx).toBe(50);
    expect(result.hiddenAbove).toBe(0);
    expect(result.hiddenBelow).toBe(50);
  });

  it("handles 0 messages", () => {
    const result = computeWindow(0, 50, 0);
    expect(result.visibleCount).toBe(0);
    expect(result.hiddenAbove).toBe(0);
    expect(result.hiddenBelow).toBe(0);
  });

  it("handles 1 message", () => {
    const result = computeWindow(1, 50, 0);
    expect(result.visibleCount).toBe(1);
    expect(result.hiddenAbove).toBe(0);
  });

  it("handles exact window size", () => {
    const result = computeWindow(50, 50, 0);
    expect(result.startIdx).toBe(0);
    expect(result.endIdx).toBe(50);
    expect(result.visibleCount).toBe(50);
    expect(result.hiddenAbove).toBe(0);
  });

  it("scroll offset clamped to max", () => {
    // If someone tries to scroll beyond the top
    const maxOffset = Math.max(0, 100 - 50);
    const clampedOffset = Math.min(999, maxOffset);
    const result = computeWindow(100, 50, clampedOffset);
    expect(result.startIdx).toBe(0);
    expect(result.hiddenBelow).toBe(50);
  });
});

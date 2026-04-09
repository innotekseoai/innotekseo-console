import { describe, it, expect, vi } from "vitest";
import { createStreamCallbacks, type TerminalMessage } from "../../src/terminal/stream-adapter.js";

describe("StreamAdapter", () => {
  it("appends text to the current assistant message", () => {
    const messages: TerminalMessage[] = [];
    const setMessages = vi.fn((updater: (msgs: TerminalMessage[]) => TerminalMessage[]) => {
      const result = updater(messages);
      messages.length = 0;
      messages.push(...result);
    });
    const setRunning = vi.fn();
    const setTool = vi.fn();

    const callbacks = createStreamCallbacks(setMessages, setRunning, setTool, async () => "allow" as const);
    callbacks.onText("Hello ");
    callbacks.onText("world");
    // Text is buffered; onDone flushes the buffer
    callbacks.onDone();

    expect(messages).toHaveLength(1);
    expect(messages[0]!.role).toBe("assistant");
    expect(messages[0]!.content).toBe("Hello world");
  });

  it("flushes text immediately on newlines", () => {
    const messages: TerminalMessage[] = [];
    const setMessages = vi.fn((updater: (msgs: TerminalMessage[]) => TerminalMessage[]) => {
      const result = updater(messages);
      messages.length = 0;
      messages.push(...result);
    });
    const setRunning = vi.fn();
    const setTool = vi.fn();

    const callbacks = createStreamCallbacks(setMessages, setRunning, setTool, async () => "allow" as const);
    callbacks.onText("Line one\n");

    // Newline triggers immediate flush without needing onDone
    expect(messages).toHaveLength(1);
    expect(messages[0]!.content).toBe("Line one\n");
  });

  it("sets current tool on onToolCall", () => {
    const setMessages = vi.fn();
    const setRunning = vi.fn();
    const setTool = vi.fn();

    const callbacks = createStreamCallbacks(setMessages, setRunning, setTool, async () => "allow" as const);
    callbacks.onToolCall("scan_project", {});

    expect(setTool).toHaveBeenCalledWith("scan_project");
  });

  it("clears current tool on onToolResult", () => {
    const setMessages = vi.fn();
    const setRunning = vi.fn();
    const setTool = vi.fn();

    const callbacks = createStreamCallbacks(setMessages, setRunning, setTool, async () => "allow" as const);
    callbacks.onToolResult("scan_project", "ok", false);

    expect(setTool).toHaveBeenCalledWith(null);
  });

  it("sets running to false on onDone", () => {
    const setMessages = vi.fn();
    const setRunning = vi.fn();
    const setTool = vi.fn();

    const callbacks = createStreamCallbacks(setMessages, setRunning, setTool, async () => "allow" as const);
    callbacks.onDone();

    expect(setRunning).toHaveBeenCalledWith(false);
  });

  it("calls setTokens on onUsage", () => {
    const setMessages = vi.fn();
    const setRunning = vi.fn();
    const setTool = vi.fn();
    const setTokens = vi.fn();

    const callbacks = createStreamCallbacks(setMessages, setRunning, setTool, async () => "allow" as const, setTokens);
    callbacks.onUsage?.({ promptTokens: 100, completionTokens: 50, totalTokens: 150 });

    expect(setTokens).toHaveBeenCalledWith(expect.any(Function));
  });
});

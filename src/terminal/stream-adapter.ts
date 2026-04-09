import type { AgentCallbacks } from "../agent/runtime.js";

export interface TerminalMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: unknown;
  isError?: boolean;
  timestamp: number;
}

export type ApprovalResult = "allow" | "deny" | "session_allow";

let messageCounter = 0;
function nextId(): string {
  return `msg-${++messageCounter}`;
}

/**
 * Render throttle: buffer streamed text and flush to state at most once per interval.
 * Prevents Ink from re-rendering the entire chat on every single token.
 */
const FLUSH_INTERVAL_MS = 150;

export function createStreamCallbacks(
  setMessages: (updater: (msgs: TerminalMessage[]) => TerminalMessage[]) => void,
  setRunning: (running: boolean) => void,
  setCurrentTool: (tool: string | null) => void,
  requestApproval: (toolName: string, args: Record<string, unknown>) => Promise<ApprovalResult>,
  setTokens?: (updater: (prev: { input: number; output: number }) => { input: number; output: number }) => void,
): AgentCallbacks {
  let textBuffer = "";
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  function flushText() {
    if (!textBuffer) return;
    const chunk = textBuffer;
    textBuffer = "";
    flushTimer = null;
    setMessages((msgs) => {
      const last = msgs[msgs.length - 1];
      if (last && last.role === "assistant") {
        return [...msgs.slice(0, -1), { ...last, content: last.content + chunk }];
      }
      return [...msgs, { id: nextId(), role: "assistant", content: chunk, timestamp: Date.now() }];
    });
  }

  function scheduleFlush() {
    if (!flushTimer) {
      flushTimer = setTimeout(flushText, FLUSH_INTERVAL_MS);
    }
  }

  return {
    onText(text: string) {
      textBuffer += text;
      // Flush immediately on newlines (keeps tool/section boundaries responsive)
      if (text.includes("\n")) {
        if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
        flushText();
      } else {
        scheduleFlush();
      }
    },

    onToolCall(name: string, args: Record<string, unknown>) {
      // Flush any pending text before showing tool call
      if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
      flushText();
      setCurrentTool(name);
      setMessages((msgs) => [
        ...msgs,
        { id: nextId(), role: "tool", content: "", toolName: name, toolArgs: args, timestamp: Date.now() },
      ]);
    },

    onToolResult(name: string, result: unknown, isError: boolean) {
      setCurrentTool(null);
      setMessages((msgs) => {
        const lastToolIdx = msgs.findLastIndex((m: TerminalMessage) => m.role === "tool" && m.toolName === name && !m.toolResult);
        if (lastToolIdx >= 0) {
          const updated = [...msgs];
          updated[lastToolIdx] = {
            ...updated[lastToolIdx]!,
            toolResult: result,
            isError,
            content: typeof result === "string" ? result : JSON.stringify(result),
          };
          return updated;
        }
        return msgs;
      });
    },

    onUsage(usage: { promptTokens: number; completionTokens: number; totalTokens: number }) {
      setTokens?.((prev) => ({
        input: prev.input + usage.promptTokens,
        output: prev.output + usage.completionTokens,
      }));
    },

    async onApproval(name: string, args: Record<string, unknown>): Promise<"allow" | "deny"> {
      const result = await requestApproval(name, args);
      return result === "deny" ? "deny" : "allow";
    },

    onDone() {
      // Flush any remaining buffered text
      if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
      flushText();
      setRunning(false);
      setCurrentTool(null);
    },
  };
}

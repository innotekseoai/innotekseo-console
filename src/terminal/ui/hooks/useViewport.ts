import { useState, useCallback, useEffect, useRef } from "react";
import type { TerminalMessage } from "../../stream-adapter.js";

const DEFAULT_WINDOW_SIZE = 200;

export interface ViewportState {
  /** The windowed slice of messages to render */
  visibleMessages: TerminalMessage[];
  /** Scroll up by one page (shows older messages) */
  scrollUp: () => void;
  /** Scroll down by one page (shows newer messages) */
  scrollDown: () => void;
  /** Jump to bottom (most recent messages) */
  scrollToBottom: () => void;
  /** Whether the viewport is at the bottom */
  isAtBottom: boolean;
  /** How many messages are hidden above */
  hiddenAbove: number;
  /** How many messages are hidden below */
  hiddenBelow: number;
  /** Current scroll offset from bottom (0 = at bottom) */
  scrollOffset: number;
}

const SCROLL_STEP = 10;

export function useViewport(
  messages: TerminalMessage[],
  windowSize: number = DEFAULT_WINDOW_SIZE,
): ViewportState {
  const [scrollOffset, setScrollOffset] = useState(0);
  const wasAtBottomRef = useRef(true);
  const prevLengthRef = useRef(messages.length);

  // Auto-scroll to bottom when new messages arrive and user was at bottom
  useEffect(() => {
    if (messages.length > prevLengthRef.current && wasAtBottomRef.current) {
      setScrollOffset(0);
    }
    prevLengthRef.current = messages.length;
  }, [messages.length]);

  const isAtBottom = scrollOffset === 0;

  useEffect(() => {
    wasAtBottomRef.current = isAtBottom;
  }, [isAtBottom]);

  const scrollUp = useCallback(() => {
    setScrollOffset((prev) => {
      const maxOffset = Math.max(0, messages.length - windowSize);
      return Math.min(prev + SCROLL_STEP, maxOffset);
    });
  }, [messages.length, windowSize]);

  const scrollDown = useCallback(() => {
    setScrollOffset((prev) => Math.max(0, prev - SCROLL_STEP));
  }, []);

  const scrollToBottom = useCallback(() => {
    setScrollOffset(0);
  }, []);

  // Compute visible window
  const total = messages.length;
  const endIdx = total - scrollOffset;
  const startIdx = Math.max(0, endIdx - windowSize);
  const visibleMessages = messages.slice(startIdx, endIdx);

  const hiddenAbove = startIdx;
  const hiddenBelow = scrollOffset;

  return {
    visibleMessages,
    scrollUp,
    scrollDown,
    scrollToBottom,
    isAtBottom,
    hiddenAbove,
    hiddenBelow,
    scrollOffset,
  };
}

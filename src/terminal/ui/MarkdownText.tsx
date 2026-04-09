import React, { useMemo } from "react";
import { Box, Text } from "ink";

let renderMarkdown: ((content: string) => string) | null = null;

async function initRenderer(): Promise<void> {
  if (renderMarkdown) return;
  try {
    const { Marked } = await import("marked");
    const { markedTerminal } = await import("marked-terminal");
    const marked = new Marked(markedTerminal({ tab: 2, emoji: false }));
    renderMarkdown = (content: string) => {
      const result = marked.parse(content);
      return typeof result === "string" ? result : content;
    };
  } catch {
    renderMarkdown = (content: string) => content;
  }
}

void initRenderer();

interface MarkdownTextProps {
  content: string;
  isStreaming?: boolean;
}

export function MarkdownText({ content, isStreaming }: MarkdownTextProps) {
  // During streaming: render plain text (fast, no flicker from markdown re-parse)
  // When finalized: parse markdown for styled output (runs once)
  const rendered = useMemo(() => {
    if (!content) return "";
    if (isStreaming) return content; // Plain text during streaming — parsed when done
    if (!renderMarkdown) return content;
    return renderMarkdown(content);
  }, [content, isStreaming]);

  const trimmed = rendered.replace(/\n+$/, "");

  return (
    <Box flexDirection="column" marginLeft={2}>
      <Text color="cyan" bold>InnotekSEO</Text>
      <Box marginLeft={2}>
        <Text wrap="wrap">
          {trimmed}
          {isStreaming ? <Text color="cyan">{"\u2588"}</Text> : null}
        </Text>
      </Box>
    </Box>
  );
}

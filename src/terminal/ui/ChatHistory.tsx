import React, { useRef } from "react";
import { Box, Static, Text } from "ink";
import Spinner from "ink-spinner";
import type { TerminalMessage } from "../stream-adapter.js";
import { MarkdownText } from "./MarkdownText.js";
import { ToolDetail } from "./ToolDetail.js";

const MAX_SHELL_LINES = 20;

interface ChatHistoryProps {
  messages: TerminalMessage[];
  currentTool: string | null;
  isRunning: boolean;
}

const TOOL_LABELS: Record<string, string> = {
  read_file: "Reading file",
  write_file: "Writing file",
  edit_file: "Editing file",
  list_files: "Listing files",
  search_files: "Searching files",
  scan_project: "Scanning project",
  find_file: "Finding file",
  git_status: "Git status",
  git_commit: "Git commit",
  git_diff: "Git diff",
  git_log: "Git log",
  git_revert: "Git revert",
  git_stage: "Git stage",
  run_shell: "Running command",
  shell: "Shell",
};

function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? `Running ${name}`;
}

function UserMessage({ content }: { content: string }) {
  return (
    <Box marginLeft={2}>
      <Text color="white" bold>You: </Text>
      <Text>{content}</Text>
    </Box>
  );
}

function ShellOutput({ message }: { message: TerminalMessage }) {
  const content = message.content || "";
  const lines = content.split("\n");
  const truncated = lines.length > MAX_SHELL_LINES;
  const visible = truncated ? lines.slice(-MAX_SHELL_LINES) : lines;
  const borderColor = message.isError ? "red" : "gray";

  return (
    <Box flexDirection="column" marginLeft={2} marginY={0}>
      <Box
        flexDirection="column"
        borderStyle="single"
        borderColor={borderColor}
        paddingX={1}
      >
        <Box>
          <Text color="gray" bold>$ </Text>
          <Text color="white" dimColor>{message.toolArgs?.cmd as string ?? "shell"}</Text>
          {truncated && <Text color="gray"> ({lines.length} lines, showing last {MAX_SHELL_LINES})</Text>}
        </Box>
        {visible.map((line, i) => (
          <Text key={i} color="gray" wrap="truncate">{line}</Text>
        ))}
      </Box>
    </Box>
  );
}

function CompletedToolMessage({ message }: { message: TerminalMessage }) {
  if (message.toolName === "shell") {
    return <ShellOutput message={message} />;
  }
  return (
    <ToolDetail
      toolName={message.toolName ?? "tool"}
      toolArgs={message.toolArgs ?? {}}
      toolResult={message.toolResult}
      isError={message.isError ?? false}
    />
  );
}

function StaticMessage({ msg }: { msg: TerminalMessage }) {
  switch (msg.role) {
    case "user":
      return <UserMessage content={msg.content} />;
    case "assistant":
      return <MarkdownText content={msg.content} />;
    case "tool":
      return <CompletedToolMessage message={msg} />;
    default:
      return null;
  }
}

export function ChatHistory({ messages, currentTool, isRunning }: ChatHistoryProps) {
  // Track how many messages have been committed to Static.
  // Static items are rendered once and never re-rendered.
  // We only commit messages that are fully settled (content won't change).
  const committedCountRef = useRef(0);

  // Determine how many messages are settled (all except the last one while running)
  let settledCount = messages.length;
  if (isRunning && messages.length > 0) {
    // The last message is being actively streamed/modified — don't commit it
    settledCount = messages.length - 1;
    // Also don't commit pending tool messages (no result yet)
    while (settledCount > 0) {
      const msg = messages[settledCount - 1]!;
      if (msg.role === "tool" && msg.toolResult === undefined && !msg.isError) {
        settledCount--;
      } else {
        break;
      }
    }
  }

  // Only grow the committed count, never shrink (Static items can't be removed)
  if (settledCount > committedCountRef.current) {
    committedCountRef.current = settledCount;
  }
  const committed = committedCountRef.current;

  // Split: committed messages go to Static, rest are dynamic
  const staticMessages = messages.slice(0, committed);
  const dynamicMessages = messages.slice(committed);

  return (
    <Box flexDirection="column" flexGrow={1}>
      {/* Committed messages: rendered once by Ink, never re-rendered */}
      {staticMessages.length > 0 && (
        <Static items={staticMessages}>
          {(msg) => (
            <Box key={msg.id}>
              <StaticMessage msg={msg} />
            </Box>
          )}
        </Static>
      )}

      {/* Dynamic messages: actively changing, re-rendered on each update */}
      {dynamicMessages.map((msg) => {
        if (msg.role === "user") {
          return <UserMessage key={msg.id} content={msg.content} />;
        }
        if (msg.role === "assistant") {
          return (
            <MarkdownText
              key={msg.id}
              content={msg.content}
              isStreaming={isRunning && !currentTool && msg === dynamicMessages[dynamicMessages.length - 1]}
            />
          );
        }
        if (msg.role === "tool") {
          if (msg.toolResult === undefined && !msg.isError) {
            return (
              <Box key={msg.id} marginLeft={4}>
                <Spinner type="dots" />
                <Text color="yellow"> {toolLabel(msg.toolName ?? "tool")}</Text>
              </Box>
            );
          }
          return <CompletedToolMessage key={msg.id} message={msg} />;
        }
        return null;
      })}

      {/* Spinner for a tool call not yet in messages array */}
      {isRunning && currentTool && !messages.some((m) => m.role === "tool" && m.toolName === currentTool && m.toolResult === undefined) && (
        <Box marginLeft={4}>
          <Spinner type="dots" />
          <Text color="yellow"> {toolLabel(currentTool)}</Text>
        </Box>
      )}
    </Box>
  );
}

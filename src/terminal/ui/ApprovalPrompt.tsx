import React from "react";
import { Box, Text, useInput } from "ink";
import { DiffView } from "./DiffView.js";

interface ApprovalPromptProps {
  toolName: string;
  args: Record<string, unknown>;
  onDecision: (decision: "allow" | "deny" | "session_allow") => void;
}

const MAX_PREVIEW_LINES = 10;

function truncateLines(text: string, max: number): string {
  const lines = text.split("\n");
  if (lines.length <= max) return text;
  return lines.slice(0, max).join("\n") + `\n... (${lines.length - max} more lines)`;
}

function ToolContext({ toolName, args }: { toolName: string; args: Record<string, unknown> }) {
  const filePath = typeof args.path === "string" ? args.path : "";

  // edit_file: show diff of old_text → new_text
  if (toolName === "edit_file") {
    const oldText = typeof args.old_text === "string" ? args.old_text : "";
    const newText = typeof args.new_text === "string" ? args.new_text : "";

    return (
      <Box flexDirection="column" marginY={0}>
        {filePath && <Text color="gray">  File: {filePath}</Text>}
        {oldText && newText && (
          <Box marginLeft={2} marginTop={0}>
            <DiffView oldText={oldText} newText={newText} />
          </Box>
        )}
      </Box>
    );
  }

  // write_file: show file path + content preview
  if (toolName === "write_file") {
    const content = typeof args.content === "string" ? args.content : "";

    return (
      <Box flexDirection="column">
        {filePath && <Text color="gray">  File: {filePath}</Text>}
        {content && (
          <Box marginLeft={2} flexDirection="column">
            <Text color="gray" dimColor wrap="truncate">{truncateLines(content, MAX_PREVIEW_LINES)}</Text>
          </Box>
        )}
      </Box>
    );
  }

  // run_shell: show the full command
  if (toolName === "run_shell") {
    const cmd = typeof args.cmd === "string" ? args.cmd : typeof args.command === "string" ? args.command : "";

    return (
      <Box flexDirection="column">
        <Box marginLeft={2}>
          <Text color="gray">$ </Text>
          <Text color="white">{cmd}</Text>
        </Box>
      </Box>
    );
  }

  // git_commit: show commit message
  if (toolName === "git_commit") {
    const message = typeof args.message === "string" ? args.message : "";

    return (
      <Box flexDirection="column">
        {message && (
          <Box marginLeft={2}>
            <Text color="gray">Message: </Text>
            <Text color="white">{message}</Text>
          </Box>
        )}
      </Box>
    );
  }

  // Default: show file path if available, otherwise summarize args
  if (filePath) {
    return <Text color="gray">  File: {filePath}</Text>;
  }

  // Show condensed args for unknown tools
  const argsStr = JSON.stringify(args, null, 2);
  if (argsStr.length > 2) { // not just "{}"
    const truncated = argsStr.length > 500 ? argsStr.slice(0, 500) + "..." : argsStr;
    return (
      <Box marginLeft={2}>
        <Text color="gray" dimColor wrap="truncate">{truncated}</Text>
      </Box>
    );
  }

  return null;
}

export function ApprovalPrompt({ toolName, args, onDecision }: ApprovalPromptProps) {
  useInput((input) => {
    const lower = input.toLowerCase();
    if (lower === "a" || lower === "y") onDecision("allow");
    if (lower === "s") onDecision("session_allow");
    if (lower === "d" || lower === "n") onDecision("deny");
  });

  return (
    <Box flexDirection="column" marginLeft={2} borderStyle="single" borderColor="yellow" paddingX={1}>
      <Text color="yellow" bold>Agent wants to run: {toolName}</Text>
      <ToolContext toolName={toolName} args={args} />
      <Box marginTop={1}>
        <Text color="green">[A]llow once</Text>
        <Text color="gray">  </Text>
        <Text color="cyan">[S]ession allow</Text>
        <Text color="gray">  </Text>
        <Text color="red">[D]eny</Text>
      </Box>
    </Box>
  );
}

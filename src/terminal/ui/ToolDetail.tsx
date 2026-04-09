import React from "react";
import { Box, Text } from "ink";
import { DiffView } from "./DiffView.js";

const TOOL_LABELS: Record<string, string> = {
  read_file: "Read file",
  write_file: "Write file",
  edit_file: "Edit file",
  list_files: "List files",
  search_files: "Search files",
  find_file: "Find file",
  scan_project: "Scan project",
  run_shell: "Run command",
  git_status: "Git status",
  git_commit: "Git commit",
  git_diff: "Git diff",
  git_log: "Git log",
  git_revert: "Git revert",
  git_stage: "Git stage",
};

function toolLabel(name: string): string {
  return TOOL_LABELS[name] ?? name;
}

function truncate(text: string, maxLen: number): string {
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}

function firstNLines(text: string, n: number): string {
  const lines = text.split("\n");
  if (lines.length <= n) return text;
  return lines.slice(0, n).join("\n") + `\n... (${lines.length - n} more lines)`;
}

interface ToolDetailProps {
  toolName: string;
  toolArgs: Record<string, unknown>;
  toolResult: unknown;
  isError: boolean;
}

export function ToolDetail({ toolName, toolArgs, toolResult, isError }: ToolDetailProps) {
  const icon = isError ? "\u2717" : "\u2713";
  const iconColor = isError ? "red" : "green";
  const label = toolLabel(toolName);
  const borderColor = isError ? "red" : "green";

  // edit_file: show diff
  if (toolName === "edit_file") {
    const filePath = typeof toolArgs.path === "string" ? toolArgs.path : "";
    const oldText = typeof toolArgs.old_text === "string" ? toolArgs.old_text : "";
    const newText = typeof toolArgs.new_text === "string" ? toolArgs.new_text : "";

    return (
      <Box flexDirection="column" marginLeft={4} marginY={0}>
        <Box>
          <Text color={iconColor}>{icon} {label}</Text>
          <Text color="gray"> — {isError ? "failed" : "done"}</Text>
        </Box>
        {!isError && oldText && newText && (
          <Box marginLeft={2} flexDirection="column" borderStyle="single" borderColor={borderColor} paddingX={1}>
            <DiffView oldText={oldText} newText={newText} filePath={filePath} />
          </Box>
        )}
        {isError && toolResult ? (
          <Box marginLeft={2}>
            <Text color="red" dimColor wrap="wrap">{truncate(typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult), 300)}</Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  // write_file: show file path + preview
  if (toolName === "write_file") {
    const filePath = typeof toolArgs.path === "string" ? toolArgs.path : "";
    const content = typeof toolArgs.content === "string" ? toolArgs.content : "";

    return (
      <Box flexDirection="column" marginLeft={4}>
        <Box>
          <Text color={iconColor}>{icon} {label}</Text>
          <Text color="gray"> — {filePath}</Text>
        </Box>
        {!isError && content && (
          <Box marginLeft={2} flexDirection="column" borderStyle="single" borderColor="gray" paddingX={1}>
            <Text color="gray" wrap="truncate">{firstNLines(content, 5)}</Text>
          </Box>
        )}
        {isError && toolResult ? (
          <Box marginLeft={2}>
            <Text color="red" dimColor wrap="wrap">{truncate(typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult), 300)}</Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  // read_file: show file path
  if (toolName === "read_file") {
    const filePath = typeof toolArgs.path === "string" ? toolArgs.path : "";
    const resultStr = typeof toolResult === "string" ? toolResult : "";
    const lineCount = resultStr ? resultStr.split("\n").length : 0;

    return (
      <Box flexDirection="column" marginLeft={4}>
        <Box>
          <Text color={iconColor}>{icon} {label}</Text>
          <Text color="gray"> — {filePath}{lineCount > 0 ? ` (${lineCount} lines)` : ""}</Text>
        </Box>
        {isError && toolResult ? (
          <Box marginLeft={2}>
            <Text color="red" dimColor>{truncate(typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult), 200)}</Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  // search_files: show query + match info
  if (toolName === "search_files") {
    const query = typeof toolArgs.query === "string" ? toolArgs.query : "";
    const resultStr = typeof toolResult === "string" ? toolResult : "";
    const matchCount = resultStr ? resultStr.split("\n").filter(Boolean).length : 0;

    return (
      <Box flexDirection="column" marginLeft={4}>
        <Box>
          <Text color={iconColor}>{icon} {label}</Text>
          <Text color="gray"> — "{query}" ({matchCount} match{matchCount !== 1 ? "es" : ""})</Text>
        </Box>
      </Box>
    );
  }

  // scan_project
  if (toolName === "scan_project") {
    return (
      <Box flexDirection="column" marginLeft={4}>
        <Box>
          <Text color={iconColor}>{icon} {label}</Text>
          <Text color="gray"> — {isError ? "failed" : "done"}</Text>
        </Box>
      </Box>
    );
  }

  // run_shell: show command
  if (toolName === "run_shell") {
    const cmd = typeof toolArgs.cmd === "string" ? toolArgs.cmd : typeof toolArgs.command === "string" ? toolArgs.command : "";

    return (
      <Box flexDirection="column" marginLeft={4}>
        <Box>
          <Text color={iconColor}>{icon} {label}</Text>
          <Text color="gray"> — </Text>
          <Text color="white" dimColor>{truncate(cmd, 60)}</Text>
        </Box>
        {isError && toolResult ? (
          <Box marginLeft={2}>
            <Text color="red" dimColor wrap="wrap">{truncate(typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult), 200)}</Text>
          </Box>
        ) : null}
      </Box>
    );
  }

  // Default: simple status line
  const filePath = typeof toolArgs.path === "string" ? toolArgs.path : null;
  const errorDetail = isError && toolResult ? truncate(String(toolResult), 200) : "";

  return (
    <Box flexDirection="column" marginLeft={4}>
      <Box>
        <Text color={iconColor}>{icon} {label}</Text>
        {filePath && <Text color="gray"> — {filePath}</Text>}
        {!filePath && <Text color="gray"> — {isError ? "failed" : "done"}</Text>}
      </Box>
      {errorDetail ? (
        <Box marginLeft={2}>
          <Text color="red" dimColor wrap="wrap">{errorDetail}</Text>
        </Box>
      ) : null}
    </Box>
  );
}

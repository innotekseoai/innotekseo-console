import React from "react";
import { Box, Text } from "ink";

const MAX_DIFF_LINES = 15;

interface DiffViewProps {
  oldText: string;
  newText: string;
  filePath?: string;
}

/**
 * Simple line-by-line diff view for terminal display.
 * Shows removed lines in red, added lines in green.
 */
export function DiffView({ oldText, newText, filePath }: DiffViewProps) {
  const oldLines = oldText.split("\n");
  const newLines = newText.split("\n");

  const diffLines: Array<{ type: "remove" | "add" | "context"; text: string }> = [];

  // Build a simple diff: show all old lines as removed, all new lines as added
  // For small surgical edits this is clear enough; a full LCS would be overkill
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);

  // Lines only in old → removed
  for (const line of oldLines) {
    if (!newSet.has(line)) {
      diffLines.push({ type: "remove", text: line });
    }
  }

  // Lines only in new → added
  for (const line of newLines) {
    if (!oldSet.has(line)) {
      diffLines.push({ type: "add", text: line });
    }
  }

  // If no actual diff (identical content), show as context
  if (diffLines.length === 0) {
    return (
      <Box marginLeft={2}>
        <Text color="gray">(no changes)</Text>
      </Box>
    );
  }

  const truncated = diffLines.length > MAX_DIFF_LINES;
  const visible = truncated ? diffLines.slice(0, MAX_DIFF_LINES) : diffLines;

  return (
    <Box flexDirection="column">
      {filePath && (
        <Text color="cyan" dimColor>{filePath}</Text>
      )}
      {visible.map((line, i) => {
        if (line.type === "remove") {
          return <Text key={i} color="red" wrap="truncate">{`- ${line.text}`}</Text>;
        }
        if (line.type === "add") {
          return <Text key={i} color="green" wrap="truncate">{`+ ${line.text}`}</Text>;
        }
        return <Text key={i} color="gray" wrap="truncate">{`  ${line.text}`}</Text>;
      })}
      {truncated && (
        <Text color="gray">{`  ... ${diffLines.length - MAX_DIFF_LINES} more lines`}</Text>
      )}
    </Box>
  );
}

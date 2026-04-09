import React from "react";
import { Box, Text } from "ink";
import Spinner from "ink-spinner";

interface StatusBarProps {
  provider: string;
  model: string;
  mode: "supervised" | "autopilot";
  project: string;
  isRunning: boolean;
  tokens?: { input: number; output: number };
  activeWorker?: string | null;
  sessionStatus?: string;
}

function formatK(n: number): string {
  if (n === 0) return "0";
  return n >= 1000 ? (n / 1000).toFixed(1) + "k" : String(n);
}

export function StatusBar({ provider, model, mode, project, isRunning, tokens, activeWorker, sessionStatus }: StatusBarProps) {
  const color = isRunning ? "yellow" : "green";
  return (
    <Box flexDirection="column">
      {isRunning && activeWorker && (
        <Box paddingX={2}>
          <Spinner type="dots" />
          <Text color="yellow"> {activeWorker}</Text>
        </Box>
      )}
      {sessionStatus && (
        <Box paddingX={2}>
          <Text color="gray">{sessionStatus}</Text>
        </Box>
      )}
      <Box borderStyle="single" borderColor={color} paddingX={1}>
        <Text color={color}>{provider}</Text>
        <Text color="gray"> · </Text>
        <Text color="gray">{model}</Text>
        <Text color="gray"> · </Text>
        <Text color={mode === "supervised" ? "cyan" : "magenta"}>{mode}</Text>
        <Text color="gray"> · </Text>
        <Text color="white">{project}</Text>
        {tokens && (tokens.input > 0 || tokens.output > 0) && (
          <>
            <Text color="gray"> · </Text>
            <Text color="gray">↑{formatK(tokens.input)} ↓{formatK(tokens.output)}</Text>
          </>
        )}
      </Box>
    </Box>
  );
}

import React, { useState, useCallback } from "react";
import { Box, Text, useInput } from "ink";
import TextInput from "ink-text-input";

interface InputFieldProps {
  onSubmit: (text: string) => void;
  onSlash: (partial: string) => void;
  disabled: boolean;
}

export function InputField({ onSubmit, onSlash, disabled }: InputFieldProps) {
  const [value, setValue] = useState("");
  const [previousLines, setPreviousLines] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const isMultiline = previousLines.length > 0;
  const totalLines = previousLines.length + 1;

  const handleChange = useCallback((val: string) => {
    setValue(val);
    if (!isMultiline && val.startsWith("/")) {
      onSlash(val);
    }
  }, [onSlash, isMultiline]);

  const handleSubmit = useCallback((val: string) => {
    // Combine all lines
    const allLines = [...previousLines, val];
    const full = allLines.join("\n").trim();
    if (!full) return;

    setHistory((prev) => [full, ...prev]);
    setHistoryIndex(-1);
    setValue("");
    setPreviousLines([]);
    onSubmit(full);
  }, [onSubmit, previousLines]);

  useInput((input, key) => {
    if (disabled) return;

    // Ctrl+J: add newline (works on all terminals including Termux)
    if (key.ctrl && input === "j") {
      setPreviousLines((prev) => [...prev, value]);
      setValue("");
      return;
    }

    // History navigation (only when single-line and on first/last line)
    if (!isMultiline) {
      if (key.upArrow && history.length > 0) {
        const nextIdx = Math.min(historyIndex + 1, history.length - 1);
        setHistoryIndex(nextIdx);
        const entry = history[nextIdx] ?? "";
        // If history entry is multiline, load first line and queue rest
        const lines = entry.split("\n");
        if (lines.length > 1) {
          setPreviousLines(lines.slice(0, -1));
          setValue(lines[lines.length - 1] ?? "");
        } else {
          setValue(entry);
        }
      }
      if (key.downArrow) {
        const nextIdx = historyIndex - 1;
        if (nextIdx < 0) {
          setHistoryIndex(-1);
          setValue("");
          setPreviousLines([]);
        } else {
          setHistoryIndex(nextIdx);
          const entry = history[nextIdx] ?? "";
          const lines = entry.split("\n");
          if (lines.length > 1) {
            setPreviousLines(lines.slice(0, -1));
            setValue(lines[lines.length - 1] ?? "");
          } else {
            setPreviousLines([]);
            setValue(entry);
          }
        }
      }
    }

    // Backspace on empty current line: pop previous line back
    if (key.backspace && value === "" && isMultiline) {
      const popped = previousLines[previousLines.length - 1] ?? "";
      setPreviousLines((prev) => prev.slice(0, -1));
      setValue(popped);
    }
  });

  return (
    <Box flexDirection="column">
      {/* Show previous lines in multiline mode */}
      {previousLines.map((line, i) => (
        <Box key={i}>
          <Text color="gray">{i === 0 ? "  > " : "  . "}</Text>
          <Text color="gray">{line}</Text>
        </Box>
      ))}
      {/* Current input line — don't render TextInput when disabled to avoid stealing keystrokes from ApprovalPrompt */}
      <Box>
        <Text color={disabled ? "gray" : "green"}>{isMultiline ? "  . " : "  > "}</Text>
        {disabled ? (
          <Text color="gray">Agent is working...</Text>
        ) : (
          <TextInput
            value={value}
            onChange={handleChange}
            onSubmit={handleSubmit}
            placeholder={isMultiline ? "" : "Type a message or /command"}
          />
        )}
        {isMultiline && (
          <Text color="gray"> ({totalLines} lines, Ctrl+J new line)</Text>
        )}
      </Box>
    </Box>
  );
}

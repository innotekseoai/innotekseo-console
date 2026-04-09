import React from "react";
import { Box, Text } from "ink";

interface SuggestionsBarProps {
  suggestions: string[];
  onSelect: (suggestion: string) => void;
}

export function SuggestionsBar({ suggestions }: SuggestionsBarProps) {
  if (suggestions.length === 0) return null;
  return (
    <Box>
      <Text color="gray">  Try: </Text>
      {suggestions.map((s, i) => (
        <React.Fragment key={s}>
          <Text color="cyan">[{i + 1}] {s}</Text>
          {i < suggestions.length - 1 && <Text color="gray">  </Text>}
        </React.Fragment>
      ))}
    </Box>
  );
}

import React from "react";
import { Box, Text } from "ink";

interface ScrollIndicatorProps {
  hiddenAbove: number;
  hiddenBelow: number;
  isAtBottom: boolean;
}

export function ScrollIndicator({ hiddenAbove, hiddenBelow, isAtBottom }: ScrollIndicatorProps) {
  return (
    <>
      {hiddenAbove > 0 && (
        <Box marginLeft={2}>
          <Text color="gray">{"\u2191"} {hiddenAbove} more message{hiddenAbove !== 1 ? "s" : ""} above (Shift+Up)</Text>
        </Box>
      )}
      {!isAtBottom && hiddenBelow > 0 && (
        <Box marginLeft={2}>
          <Text color="yellow">{"\u2193"} New messages below (Shift+Down)</Text>
        </Box>
      )}
    </>
  );
}

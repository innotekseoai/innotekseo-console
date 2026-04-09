import React from "react";
import { Box, Text } from "ink";

interface ToastDisplayProps {
  toasts: Array<{ id: string; message: string; color: string }>;
}

export function ToastDisplay({ toasts }: ToastDisplayProps) {
  if (toasts.length === 0) return null;
  return (
    <Box flexDirection="column">
      {toasts.map((t) => (
        <Text key={t.id} color={t.color}>  {t.message}</Text>
      ))}
    </Box>
  );
}

import React, { useMemo } from "react";
import { Box, Text } from "ink";
import SelectInput from "ink-select-input";

interface CommandItem {
  name: string;
  description: string;
}

interface CommandPaletteProps {
  commands: CommandItem[];
  filter: string;
  onSelect: (name: string) => void;
  onCancel: () => void;
}

export function CommandPalette({ commands, filter, onSelect }: CommandPaletteProps) {
  const query = filter.startsWith("/") ? filter.slice(1).toLowerCase() : filter.toLowerCase();

  const filtered = useMemo(() => {
    if (!query) return commands;
    return commands.filter((c) => c.name.toLowerCase().includes(query));
  }, [commands, query]);

  if (filtered.length === 0) {
    return (
      <Box marginLeft={4}>
        <Text color="gray">No matching commands</Text>
      </Box>
    );
  }

  const items = filtered.map((c) => ({
    label: `/${c.name}  ${c.description}`,
    value: c.name,
  }));

  return (
    <Box flexDirection="column" marginLeft={4} borderStyle="single" borderColor="gray" paddingX={1}>
      <SelectInput
        items={items}
        onSelect={(item) => onSelect(item.value)}
      />
    </Box>
  );
}

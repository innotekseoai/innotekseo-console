import React from "react";
import { Box, Text } from "ink";

export function WelcomeBanner() {
  return (
    <Box flexDirection="column" marginBottom={1}>
      <Text color="gray">  Type your first message or try a command:</Text>
      <Text color="cyan">    /audit     </Text>
      <Text color="gray">Run a full SEO audit</Text>
      <Text color="cyan">    /scan      </Text>
      <Text color="gray">Scan your project files</Text>
      <Text color="cyan">    /help      </Text>
      <Text color="gray">See all commands</Text>
    </Box>
  );
}

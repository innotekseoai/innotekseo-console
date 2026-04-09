import React from "react";
import { Box } from "ink";
import { Chat } from "./Chat.js";
import type { TerminalSession } from "../session.js";
import type { TerminalMessage } from "../stream-adapter.js";

interface AppProps {
  session: TerminalSession;
  agentMode: "supervised" | "autopilot";
  projectName: string;
  isFirstRun: boolean;
  initialMessages?: TerminalMessage[];
}

export function App({ session, agentMode, projectName, isFirstRun, initialMessages }: AppProps) {
  return (
    <Box flexDirection="column" width="100%">
      <Chat
        session={session}
        agentMode={agentMode}
        projectName={projectName}
        showWelcome={isFirstRun}
        initialMessages={initialMessages}
      />
    </Box>
  );
}

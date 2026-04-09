import React, { useState, useCallback, useEffect, useRef } from "react";
import { Box, useApp, useInput } from "ink";
import { ChatHistory } from "./ChatHistory.js";
import { InputField } from "./InputField.js";
import { StatusBar } from "./StatusBar.js";
import { CommandPalette } from "./CommandPalette.js";
import { ApprovalPrompt } from "./ApprovalPrompt.js";
import { WelcomeBanner } from "./WelcomeBanner.js";
import { useToast } from "./useToast.js";
import { ToastDisplay } from "./ToastDisplay.js";
import { SuggestionsBar } from "./SuggestionsBar.js";
import { ScrollIndicator } from "./ScrollIndicator.js";
import { createStreamCallbacks, type TerminalMessage, type ApprovalResult } from "../stream-adapter.js";
import type { TerminalSession } from "../session.js";
import { shouldRequestApproval } from "../approval-logic.js";
import { executeShellCommand } from "./commands/shell-handler.js";
import { dispatchSlashCommand, type SlashHandlerContext } from "./commands/slash-handlers.js";
import { nextId } from "./commands/helpers.js";
import { useViewport } from "./hooks/useViewport.js";

interface ChatProps {
  session: TerminalSession;
  agentMode: "supervised" | "autopilot";
  projectName: string;
  showWelcome: boolean;
  initialMessages?: TerminalMessage[];
}

interface PendingApproval {
  toolName: string;
  args: Record<string, unknown>;
  resolve: (decision: ApprovalResult) => void;
}

export function Chat({ session, agentMode, projectName, showWelcome, initialMessages }: ChatProps) {
  // ── State ──
  const [messages, setMessages] = useState<TerminalMessage[]>(initialMessages ?? []);
  const [isRunning, setIsRunning] = useState(false);
  const [currentTool, setCurrentTool] = useState<string | null>(null);
  const [showPalette, setShowPalette] = useState(false);
  const [paletteFilter, setPaletteFilter] = useState("");
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);
  const [sessionAllowedTools, setSessionAllowedTools] = useState<Set<string>>(new Set());
  const [welcomeShown, setWelcomeShown] = useState(showWelcome);
  const [tokens, setTokens] = useState({ input: 0, output: 0 });
  const { toasts, addToast } = useToast();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [lastPlan, setLastPlan] = useState<string | null>(null);
  const [activeWorker, setActiveWorker] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState("");
  const { exit } = useApp();
  const viewport = useViewport(messages);

  // ── Message persistence ──
  const submittingRef = useRef(false);
  const prevMsgCount = useRef(messages.length);
  useEffect(() => {
    if (messages.length > prevMsgCount.current) {
      const newMsgs = messages.slice(prevMsgCount.current);
      for (const msg of newMsgs) {
        if (msg.role === "user" || (msg.role === "assistant" && !isRunning)) {
          session.saveMessage(msg.role, msg.content, msg.toolName);
        }
      }
    }
    prevMsgCount.current = messages.length;
  }, [messages.length, isRunning]);

  // ── Key bindings ──
  useInput((_input, key) => {
    if (pendingApproval) return;
    if (key.ctrl && _input === "c") {
      if (isRunning) {
        setIsRunning(false);
        setCurrentTool(null);
        setMessages((prev) => [
          ...prev,
          { id: nextId("sys"), role: "assistant", content: "\nTask cancelled.", timestamp: Date.now() },
        ]);
      } else {
        exit();
      }
    }
    if (key.ctrl && _input === "l") {
      setMessages([]);
    }
    if (!isRunning && suggestions.length > 0 && /^[1-9]$/.test(_input)) {
      const idx = parseInt(_input) - 1;
      if (idx < suggestions.length) {
        handleSubmit(suggestions[idx]!);
      }
    }
    // Scroll: PageUp/Down, Shift+Up/Down, or Ctrl+U/D (vim-style, works on Termux)
    if (key.pageUp || (key.shift && key.upArrow) || (key.ctrl && _input === "u")) {
      viewport.scrollUp();
    }
    if (key.pageDown || (key.shift && key.downArrow) || (key.ctrl && _input === "d")) {
      viewport.scrollDown();
    }
  });

  // ── Approval ──
  const requestApproval = useCallback(async (toolName: string, args: Record<string, unknown>): Promise<ApprovalResult> => {
    if (!shouldRequestApproval(toolName, agentMode, sessionAllowedTools)) return "allow";
    return new Promise<ApprovalResult>((resolve) => {
      setPendingApproval({ toolName, args, resolve });
    });
  }, [agentMode, sessionAllowedTools]);

  const handleApprovalDecision = useCallback((decision: "allow" | "deny" | "session_allow") => {
    if (pendingApproval) {
      if (decision === "session_allow") {
        setSessionAllowedTools((prev) => new Set(prev).add(pendingApproval.toolName));
        pendingApproval.resolve("allow");
      } else {
        pendingApproval.resolve(decision);
      }
      setPendingApproval(null);
    }
  }, [pendingApproval]);

  // ── Submit ──
  const handleSubmit = useCallback(async (text: string) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    try {
      setSuggestions([]);
      setShowPalette(false);
      setPaletteFilter("");
      if (welcomeShown) setWelcomeShown(false);
      if (!session.hasAgent()) return;

      setMessages((prev) => [
        ...prev,
        { id: nextId("user"), role: "user", content: text, timestamp: Date.now() },
      ]);
      setIsRunning(true);

      // Shell command
      if (text.startsWith("!")) {
        await executeShellCommand(text.slice(1).trim(), session.getProjectDir(), setMessages);
        setIsRunning(false);
        return;
      }

      // Slash command
      if (text.startsWith("/")) {
        const ctx: SlashHandlerContext = {
          session, args: [], agentMode, projectName, messages,
          setMessages, setIsRunning, setCurrentTool, setActiveWorker,
          setSuggestions, setLastPlan, setTokens, requestApproval,
          addToast, exit,
        };
        const handled = await dispatchSlashCommand(text, ctx);
        if (handled) return;
        // Fall through to agent if unknown command
      }

      // Freeform agent message
      const callbacks = createStreamCallbacks(setMessages, setIsRunning, setCurrentTool, requestApproval, setTokens);
      try {
        await session.runAgent(text, callbacks);
      } catch (err) {
        callbacks.onText(`Error: ${err instanceof Error ? err.message : String(err)}`);
        callbacks.onDone();
      }
    } finally {
      submittingRef.current = false;
      // Refresh session status and persist memory after every command/chat
      setSessionStatus(session.memory.getStatusLine());
      session.saveSessionMemory();
    }
  }, [session, requestApproval, welcomeShown, agentMode, projectName, messages]);

  // ── Command palette ──
  const handleSlash = useCallback((partial: string) => {
    setShowPalette(true);
    setPaletteFilter(partial);
  }, []);

  const handleCommandSelect = useCallback((name: string) => {
    setShowPalette(false);
    setPaletteFilter("");
    handleSubmit(`/${name}`);
  }, [handleSubmit]);

  const cmdSummaries = session.getCommandRegistry().getSummaries().map((s) => ({
    name: s.name,
    description: s.description,
  }));

  // ── Render ──
  return (
    <Box flexDirection="column" flexGrow={1}>
      {welcomeShown && messages.length === 0 && <WelcomeBanner />}
      <ScrollIndicator hiddenAbove={viewport.hiddenAbove} hiddenBelow={viewport.hiddenBelow} isAtBottom={viewport.isAtBottom} />
      <ChatHistory messages={viewport.visibleMessages} currentTool={currentTool} isRunning={isRunning} />
      {pendingApproval && (
        <ApprovalPrompt
          toolName={pendingApproval.toolName}
          args={pendingApproval.args}
          onDecision={handleApprovalDecision}
        />
      )}
      {showPalette && (
        <CommandPalette
          commands={cmdSummaries}
          filter={paletteFilter}
          onSelect={handleCommandSelect}
          onCancel={() => setShowPalette(false)}
        />
      )}
      <StatusBar
        provider={session.getProviderName()}
        model={session.getModelName()}
        mode={agentMode}
        project={projectName}
        isRunning={isRunning}
        tokens={tokens}
        activeWorker={activeWorker}
        sessionStatus={sessionStatus}
      />
      <ToastDisplay toasts={toasts} />
      {!isRunning && suggestions.length > 0 && (
        <SuggestionsBar suggestions={suggestions} onSelect={handleSubmit} />
      )}
      <InputField
        onSubmit={handleSubmit}
        onSlash={handleSlash}
        disabled={isRunning || !!pendingApproval}
      />
    </Box>
  );
}

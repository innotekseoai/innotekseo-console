import type { TerminalMessage } from "../../stream-adapter.js";
import { nextId } from "./helpers.js";

type SetMessages = (updater: (msgs: TerminalMessage[]) => TerminalMessage[]) => void;

export async function executeShellCommand(
  cmd: string,
  projectDir: string,
  setMessages: SetMessages,
): Promise<void> {
  if (!cmd) return;
  const msgId = nextId("shell");
  setMessages((prev) => [...prev, {
    id: msgId, role: "tool" as const, content: "",
    toolName: "shell", toolArgs: { cmd }, timestamp: Date.now(),
  }]);

  try {
    const { spawn } = await import("node:child_process");
    await new Promise<void>((resolve, reject) => {
      const proc = spawn("sh", ["-c", cmd], {
        cwd: projectDir,
        env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
      });
      let killed = false;
      const timeout = setTimeout(() => { killed = true; proc.kill(); }, 30000);

      const onData = (chunk: Buffer) => {
        const text = chunk.toString("utf-8");
        setMessages((prev) => {
          const idx = prev.findIndex((m) => m.id === msgId);
          if (idx < 0) return prev;
          const updated = [...prev];
          updated[idx] = { ...updated[idx]!, content: updated[idx]!.content + text };
          return updated;
        });
      };
      proc.stdout.on("data", onData);
      proc.stderr.on("data", onData);
      proc.on("close", (code) => {
        clearTimeout(timeout);
        if (killed) {
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === msgId);
            if (idx < 0) return prev;
            const updated = [...prev];
            updated[idx] = { ...updated[idx]!, content: updated[idx]!.content + "\n(timed out)", isError: true };
            return updated;
          });
        } else if (code !== 0) {
          setMessages((prev) => {
            const idx = prev.findIndex((m) => m.id === msgId);
            if (idx < 0) return prev;
            const updated = [...prev];
            updated[idx] = { ...updated[idx]!, isError: true };
            return updated;
          });
        }
        resolve();
      });
      proc.on("error", (err) => { clearTimeout(timeout); reject(err); });
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    setMessages((prev) => {
      const idx = prev.findIndex((m) => m.id === msgId);
      if (idx < 0) return prev;
      const updated = [...prev];
      updated[idx] = { ...updated[idx]!, content: errMsg, isError: true };
      return updated;
    });
  }
}

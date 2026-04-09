import { simpleGit, type SimpleGit } from "simple-git";

const COMMIT_PREFIX = "[InnotekSEO]";

export interface GitStatus {
  isClean: boolean;
  files: Array<{ path: string; status: string }>;
  branch: string;
}

export interface GitLogEntry {
  hash: string;
  message: string;
  date: string;
  author: string;
}

export class GitManager {
  private git: SimpleGit;

  constructor(directory: string) {
    this.git = simpleGit(directory);
  }

  async init(): Promise<void> { await this.git.init(); }

  async isRepo(): Promise<boolean> {
    try { await this.git.status(); return true; } catch { return false; }
  }

  async status(): Promise<GitStatus> {
    const status = await this.git.status();
    return {
      isClean: status.isClean(),
      files: status.files.map((f) => ({ path: f.path, status: f.working_dir || f.index || "unknown" })),
      branch: status.current ?? "main",
    };
  }

  async autoCommit(message: string): Promise<string> {
    await this.git.add(".");
    const result = await this.git.commit(`${COMMIT_PREFIX} ${message}`);
    return result.commit;
  }

  async diff(): Promise<string> {
    const unstaged = await this.git.diff();
    const staged = await this.git.diff(["--cached"]);
    return [staged, unstaged].filter(Boolean).join("\n");
  }

  async diffCommit(commitHash: string): Promise<string> {
    return this.git.diff([commitHash, "HEAD"]);
  }

  async revertLast(): Promise<void> {
    await this.git.revert("HEAD", ["--no-edit"]);
  }

  async log(maxCount: number = 10): Promise<GitLogEntry[]> {
    const logResult = await this.git.log({ maxCount });
    return logResult.all.map((entry) => ({
      hash: entry.hash, message: entry.message, date: entry.date, author: entry.author_name,
    }));
  }

  async stage(files: string[]): Promise<void> { await this.git.add(files); }

  async currentBranch(): Promise<string> {
    const status = await this.git.status();
    return status.current ?? "main";
  }
}

// ─── Agent Tools ───────────────────────────────────────────────────────

import type { RegisteredTool } from "./registry.js";

export function createGitTools(directory: string): RegisteredTool[] {
  const git = new GitManager(directory);

  const gitStatus: RegisteredTool = {
    name: "git_status",
    description: "Show git working tree status — modified, staged, and untracked files.",
    parameters: { type: "object", properties: {}, required: [] },
    source: "local",
    requiresApproval: false,
    handler: async () => {
      const s = await git.status();
      if (s.isClean) return `Branch: ${s.branch}\nClean — no changes.`;
      const lines = [`Branch: ${s.branch}`, `${s.files.length} changed file(s):`, ""];
      for (const f of s.files) lines.push(`  ${f.status} ${f.path}`);
      return lines.join("\n");
    },
  };

  const gitDiff: RegisteredTool = {
    name: "git_diff",
    description: "Show the diff of all staged and unstaged changes.",
    parameters: { type: "object", properties: {}, required: [] },
    source: "local",
    requiresApproval: false,
    handler: async () => {
      const d = await git.diff();
      return d || "(no changes)";
    },
  };

  const gitLog: RegisteredTool = {
    name: "git_log",
    description: "Show recent git commit history.",
    parameters: {
      type: "object",
      properties: { count: { type: "number", description: "Number of commits to show (default 10)" } },
      required: [],
    },
    source: "local",
    requiresApproval: false,
    handler: async (args) => {
      const count = (args["count"] as number) || 10;
      const entries = await git.log(count);
      return entries.map((e) => `${e.hash.slice(0, 7)} ${e.date.split("T")[0]} ${e.message}`).join("\n") || "(no commits)";
    },
  };

  const gitCommit: RegisteredTool = {
    name: "git_commit",
    description: "Stage all changes and create a commit with a message prefixed [InnotekSEO].",
    parameters: {
      type: "object",
      properties: { message: { type: "string", description: "Commit message" } },
      required: ["message"],
    },
    source: "local",
    requiresApproval: true,
    handler: async (args) => {
      const msg = args["message"] as string;
      const hash = await git.autoCommit(msg);
      return `Committed: ${hash}`;
    },
  };

  return [gitStatus, gitDiff, gitLog, gitCommit];
}

import fs from "node:fs";
import path from "node:path";
import type { Sandbox } from "../security/sandbox.js";
import type { RegisteredTool } from "./registry.js";
import { validateWrittenContent } from "../rules/validators.js";
import { CONTENT_LOSS_MIN_LINES, CONTENT_LOSS_MAX_PERCENT } from "../rules/constants.js";

/**
 * Fuzzy-find a block of text in content by normalizing whitespace.
 * Handles LLM whitespace mismatches (tabs vs spaces, extra/missing spaces).
 */
function fuzzyFindBlock(content: string, needle: string): { start: number; end: number } | null {
  // Strategy 1: trim each line and match
  const needleLines = needle.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  if (needleLines.length === 0) return null;

  const contentLines = content.split("\n");

  // Find the first needle line in the content
  for (let i = 0; i < contentLines.length; i++) {
    if (contentLines[i]!.trim() !== needleLines[0]) continue;

    // Check if subsequent lines match
    let matched = true;
    let needleIdx = 1;
    let endLineIdx = i;

    for (let j = i + 1; j < contentLines.length && needleIdx < needleLines.length; j++) {
      const trimmed = contentLines[j]!.trim();
      if (trimmed.length === 0) continue; // skip blank lines in content
      if (trimmed !== needleLines[needleIdx]) {
        matched = false;
        break;
      }
      needleIdx++;
      endLineIdx = j;
    }

    if (matched && needleIdx === needleLines.length) {
      // Calculate byte offsets
      let start = 0;
      for (let k = 0; k < i; k++) start += contentLines[k]!.length + 1;
      let end = start;
      for (let k = i; k <= endLineIdx; k++) end += contentLines[k]!.length + 1;
      // Don't include the final newline in the replacement range
      if (end > start && content[end - 1] === "\n") end--;
      return { start, end };
    }
  }

  // Strategy 2: collapse all whitespace and find substring
  const normalizeWs = (s: string) => s.replace(/\s+/g, " ").trim();
  const normalizedNeedle = normalizeWs(needle);
  if (normalizedNeedle.length < 10) return null; // too short for fuzzy match

  const normalizedContent = normalizeWs(content);
  const fuzzyIdx = normalizedContent.indexOf(normalizedNeedle);
  if (fuzzyIdx === -1) return null;

  // Map back to original content positions using character counting
  let charCount = 0;
  let start = 0;
  for (let i = 0; i < content.length; i++) {
    const normalized = normalizeWs(content.slice(0, i + 1));
    if (normalized.length >= fuzzyIdx + 1 && start === 0) {
      start = i - (normalized.length - fuzzyIdx - 1);
    }
    if (normalized.length >= fuzzyIdx + normalizedNeedle.length) {
      return { start: Math.max(0, start), end: i + 1 };
    }
  }

  return null;
}

function findFilesRecursive(
  dir: string,
  pattern: string | null,
  results: string[],
  base: string = "",
): void {
  const entries = fs.readdirSync(path.join(dir, base), { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const rel = path.join(base, entry.name);
    if (entry.isDirectory()) {
      findFilesRecursive(dir, pattern, results, rel);
    } else if (entry.isFile()) {
      if (!pattern || matchGlob(entry.name, pattern)) {
        results.push(rel);
      }
    }
  }
}

function matchGlob(filename: string, pattern: string): boolean {
  // Simple glob: *.ext or exact match
  if (pattern.startsWith("*.")) {
    return filename.endsWith(pattern.slice(1));
  }
  return filename === pattern;
}

function searchInFile(
  absPath: string,
  relPath: string,
  pattern: string,
): Array<{ file: string; line: number; text: string }> {
  const content = fs.readFileSync(absPath, "utf-8");
  const lines = content.split("\n");
  const matches: Array<{ file: string; line: number; text: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]!.includes(pattern)) {
      matches.push({ file: relPath, line: i + 1, text: lines[i]!.trim() });
    }
  }
  return matches;
}

export function createFsTools(sandbox: Sandbox): RegisteredTool[] {
  const readFile: RegisteredTool = {
    name: "read_file",
    description: "Read the contents of a file. Accepts relative paths (resolved from project root) or absolute paths.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path (relative to project root or absolute)" },
      },
      required: ["path"],
    },
    source: "local",
    requiresApproval: false,
    handler: async (args) => {
      const filePath = sandbox.resolve(args["path"] as string);
      return fs.readFileSync(filePath, "utf-8");
    },
  };

  const editFile: RegisteredTool = {
    name: "edit_file",
    description: "Make a surgical edit to a file by replacing a specific text block. PREFERRED over write_file for modifying existing files — safer because it only changes what you specify. The old_text should match the file content (minor whitespace differences are tolerated).",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path (relative to project root or absolute)" },
        old_text: { type: "string", description: "Text to find and replace. Must be unique in the file. Minor whitespace differences are tolerated." },
        new_text: { type: "string", description: "Replacement text" },
      },
      required: ["path", "old_text", "new_text"],
    },
    source: "local",
    requiresApproval: true,
    handler: async (args) => {
      const filePath = sandbox.resolve(args["path"] as string);
      const oldText = args["old_text"] as string;
      const newText = args["new_text"] as string;

      if (!fs.existsSync(filePath)) {
        throw new Error(`File not found: ${filePath}`);
      }

      let content = fs.readFileSync(filePath, "utf-8");

      // Try exact match first
      let occurrences = content.split(oldText).length - 1;

      if (occurrences === 1) {
        content = content.replace(oldText, newText);
      } else if (occurrences === 0) {
        // Fuzzy match: normalize whitespace and try again
        const match = fuzzyFindBlock(content, oldText);
        if (match) {
          content = content.slice(0, match.start) + newText + content.slice(match.end);
          occurrences = 1;
        } else {
          // Show nearby lines to help the LLM fix its old_text
          const firstLine = oldText.split("\n")[0]!.trim();
          const nearby = content.split("\n")
            .map((line, i) => ({ line, num: i + 1 }))
            .filter((l) => l.line.includes(firstLine.slice(0, 30)))
            .slice(0, 3)
            .map((l) => `  Line ${l.num}: ${l.line.slice(0, 80)}`)
            .join("\n");
          throw new Error(
            `old_text not found in file. The text you provided does not match the file content.\n` +
            `Tip: re-read the file with read_file and copy the exact text.\n` +
            (nearby ? `Nearest matches:\n${nearby}` : `First line searched: "${firstLine.slice(0, 60)}"`)
          );
        }
      }

      if (occurrences > 1) {
        throw new Error(`old_text found ${occurrences} times — must be unique. Add more surrounding context to make it unique.`);
      }

      // Validate BEFORE write — reject if errors found
      const warnings = validateWrittenContent(content, filePath);
      const errors = warnings.filter((w) => !w.includes("INFO:"));
      const infos = warnings.filter((w) => w.includes("INFO:"));
      if (errors.length > 0) {
        throw new Error(`Edit rejected — validation errors:\n${errors.join("\n")}\nFix these issues in your new_text and retry.`);
      }

      fs.writeFileSync(filePath, content, "utf-8");

      let msg = `Edited ${filePath}: replaced ${oldText.split("\n").length} lines with ${newText.split("\n").length} lines`;
      if (infos.length > 0) {
        msg += `\nℹ️ Notes:\n${infos.join("\n")}`;
      }
      return msg;
    },
  };

  const writeFile: RegisteredTool = {
    name: "write_file",
    description: "Write content to a NEW file. For modifying existing files, use edit_file instead — it is safer. Only use write_file for creating files that do not exist yet.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "File path (relative to project root or absolute)" },
        content: { type: "string", description: "Content to write" },
      },
      required: ["path", "content"],
    },
    source: "local",
    requiresApproval: true,
    handler: async (args) => {
      const filePath = sandbox.resolve(args["path"] as string);
      let content = args["content"] as string;

      // Ensure trailing newline
      if (!content.endsWith("\n")) content += "\n";

      // Content loss protection: only block if replacing a substantial file with much less content
      if (fs.existsSync(filePath)) {
        const existing = fs.readFileSync(filePath, "utf-8");
        const existingLines = existing.split("\n").length;
        const newLines = content.split("\n").length;
        const lostLines = existingLines - newLines;
        // Only block if: existing file is large (>50 lines), AND new content is significantly smaller
        if (existingLines > 50 && lostLines > CONTENT_LOSS_MIN_LINES && lostLines / existingLines > CONTENT_LOSS_MAX_PERCENT) {
          throw new Error(
            `BLOCKED: write_file would delete ${lostLines} lines (${Math.round(lostLines / existingLines * 100)}% of the file). ` +
            `Use edit_file for surgical changes instead of rewriting the entire file. ` +
            `File has ${existingLines} lines, your content has ${newLines} lines.`
          );
        }
      }

      // Validate imports exist (for .astro files)
      if (filePath.endsWith(".astro")) {
        const importRegex = /import\s+\w+\s+from\s+['"]([^'"]+)['"]/g;
        let im: RegExpExecArray | null;
        while ((im = importRegex.exec(content)) !== null) {
          const importPath = im[1]!;
          if (importPath.startsWith(".") || importPath.startsWith("@/")) {
            const resolvedImport = importPath.startsWith("@/")
              ? path.join(sandbox.getRoot(), "src", importPath.slice(2))
              : path.join(path.dirname(filePath), importPath);
            // Try with and without .astro extension
            const candidates = [resolvedImport, resolvedImport + ".astro", resolvedImport + ".ts", resolvedImport + ".tsx"];
            if (!candidates.some((c) => fs.existsSync(c))) {
              const name = importPath.split("/").pop();
              throw new Error(
                `Import "${importPath}" (component "${name}") does not exist. ` +
                `Check available components with list_files before importing. ` +
                `Searched: ${candidates[0]}`
              );
            }
          }
        }
      }

      // Validate BEFORE write — reject if errors found (skipped for non-code files)
      const contentWarnings = validateWrittenContent(content, filePath);
      const contentErrors = contentWarnings.filter((w) => !w.includes("INFO:"));
      const contentInfos = contentWarnings.filter((w) => w.includes("INFO:"));
      if (contentErrors.length > 0) {
        throw new Error(`Write rejected — validation errors:\n${contentErrors.join("\n")}\nFix these issues in your content and retry.`);
      }

      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, content, "utf-8");

      let msg = `Written ${content.length} bytes to ${filePath}`;
      if (contentInfos.length > 0) {
        msg += `\nℹ️ Notes:\n${contentInfos.join("\n")}`;
      }
      return msg;
    },
  };

  const listFiles: RegisteredTool = {
    name: "list_files",
    description: "List files in a directory. Optionally filter by glob pattern (e.g. '*.html').",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Absolute path to the directory" },
        pattern: { type: "string", description: "Optional glob pattern to filter (e.g. '*.html')" },
      },
      required: ["path"],
    },
    source: "local",
    requiresApproval: false,
    handler: async (args) => {
      const dirPath = sandbox.resolve(args["path"] as string);
      const pattern = (args["pattern"] as string) ?? null;
      if (pattern) {
        const results: string[] = [];
        findFilesRecursive(dirPath, pattern, results);
        return results;
      }
      const entries = fs.readdirSync(dirPath);
      return entries.filter((e) => !e.startsWith("."));
    },
  };

  const searchFiles: RegisteredTool = {
    name: "search_files",
    description: "Search file contents for a text pattern. Returns matching lines with file paths and line numbers.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string", description: "Absolute path to the directory to search" },
        pattern: { type: "string", description: "Text pattern to search for" },
        glob: { type: "string", description: "Optional file glob filter (e.g. '*.html')" },
      },
      required: ["path", "pattern"],
    },
    source: "local",
    requiresApproval: false,
    handler: async (args) => {
      const dirPath = sandbox.resolve(args["path"] as string);
      const pattern = args["pattern"] as string;
      const glob = (args["glob"] as string) ?? null;

      const files: string[] = [];
      findFilesRecursive(dirPath, glob, files);

      // If no glob was given, also include root-level files
      if (!glob) {
        const rootEntries = fs.readdirSync(dirPath, { withFileTypes: true });
        for (const entry of rootEntries) {
          if (entry.isFile() && !entry.name.startsWith(".")) {
            if (!files.includes(entry.name)) {
              files.push(entry.name);
            }
          }
        }
      }

      const allMatches: Array<{ file: string; line: number; text: string }> = [];
      for (const relPath of files) {
        const absPath = path.join(dirPath, relPath);
        try {
          const matches = searchInFile(absPath, relPath, pattern);
          allMatches.push(...matches);
        } catch {
          // skip unreadable files
        }
      }
      return allMatches;
    },
  };

  const runShell: RegisteredTool = {
    name: "run_shell",
    description: "Run a shell command in the project directory. Use for: npm run build, git diff, grep checks, etc. Output is capped at 5000 chars. Timeout: 60 seconds.",
    parameters: {
      type: "object",
      properties: {
        command: { type: "string", description: "Shell command to run (e.g., 'npm run build', 'git diff --stat')" },
      },
      required: ["command"],
    },
    source: "local",
    requiresApproval: true,
    handler: async (args) => {
      const cmd = args["command"] as string;

      // Block dangerous commands — check each segment of chained commands
      const blocked = ["rm -rf", "rm -r /", "mkfs", "dd if=", "> /dev/", "chmod -R 777", "curl|sh", "wget|sh"];
      // Split on ; && || to check each segment independently
      const segments = cmd.split(/[;&|]+/);
      for (const segment of segments) {
        const trimmed = segment.trim();
        for (const b of blocked) {
          if (trimmed.includes(b)) throw new Error(`Blocked: "${b}" is not allowed`);
        }
      }

      const { execSync } = await import("node:child_process");
      try {
        const output = execSync(cmd, {
          cwd: sandbox.getRoot(),
          encoding: "utf-8",
          timeout: 60000,
          maxBuffer: 1024 * 1024,
          env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
        });
        const trimmed = output.length > 5000 ? output.slice(-5000) + "\n... (truncated)" : output;
        return trimmed || "(no output)";
      } catch (err: unknown) {
        const e = err as { status?: number; stderr?: string; stdout?: string };
        const stderr = (e.stderr ?? "").slice(-2000);
        const stdout = (e.stdout ?? "").slice(-2000);
        return `Exit code: ${e.status ?? "unknown"}\n${stdout}\n${stderr}`.trim();
      }
    },
  };

  return [readFile, editFile, writeFile, listFiles, searchFiles, runShell];
}

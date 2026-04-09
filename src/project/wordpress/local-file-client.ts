// src/project/wordpress/local-file-client.ts
import fs from "node:fs";
import path from "node:path";

function collectFiles(dir: string, base: string, pattern?: string): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(path.join(dir, base), { withFileTypes: true });
  for (const entry of entries) {
    const rel = base ? path.join(base, entry.name) : entry.name;
    if (entry.isDirectory() && !entry.name.startsWith(".")) {
      results.push(...collectFiles(dir, rel, pattern));
    } else if (entry.isFile()) {
      if (!pattern || matchGlob(entry.name, pattern)) {
        results.push(rel);
      }
    }
  }
  return results;
}

function matchGlob(filename: string, pattern: string): boolean {
  const regex = new RegExp(
    "^" + pattern.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$",
  );
  return regex.test(filename);
}

export interface FileClient {
  readFile(relativePath: string): Promise<string>;
  writeFile(relativePath: string, content: string): Promise<void>;
  listFiles(pattern?: string): Promise<string[]>;
  fileExists(relativePath: string): Promise<boolean>;
}

export class LocalFileClient implements FileClient {
  private readonly wpRoot: string;
  private readonly themeName: string;

  constructor(wpRoot: string, themeName: string) {
    this.wpRoot = path.resolve(wpRoot);
    this.themeName = themeName;
  }

  get themePath(): string {
    return path.join(this.wpRoot, "wp-content", "themes", this.themeName);
  }

  private resolveSafe(relativePath: string): string {
    const resolved = path.resolve(this.themePath, relativePath);
    if (!resolved.startsWith(this.themePath)) {
      throw new Error("Path traversal detected — access denied");
    }
    return resolved;
  }

  async readFile(relativePath: string): Promise<string> {
    const absPath = this.resolveSafe(relativePath);
    return fs.readFileSync(absPath, "utf-8");
  }

  async writeFile(relativePath: string, content: string): Promise<void> {
    const absPath = this.resolveSafe(relativePath);

    // Create .bak backup if file exists
    if (fs.existsSync(absPath)) {
      const original = fs.readFileSync(absPath, "utf-8");
      fs.writeFileSync(absPath + ".bak", original, "utf-8");
    }

    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, "utf-8");
  }

  async listFiles(pattern?: string): Promise<string[]> {
    return collectFiles(this.themePath, "", pattern);
  }

  async fileExists(relativePath: string): Promise<boolean> {
    try {
      const absPath = this.resolveSafe(relativePath);
      return fs.existsSync(absPath);
    } catch {
      return false;
    }
  }
}

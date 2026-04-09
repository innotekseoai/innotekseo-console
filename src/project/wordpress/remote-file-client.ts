// src/project/wordpress/remote-file-client.ts
import SftpClient from "ssh2-sftp-client";
import path from "node:path";
import type { FileClient } from "./local-file-client.js";

export interface SftpConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  remotePath: string;
}

interface SftpFileInfo {
  name: string;
  type: string;
}

export class RemoteFileClient implements FileClient {
  private readonly config: SftpConfig;
  private readonly remotePath: string;

  constructor(config: SftpConfig) {
    this.config = config;
    this.remotePath = config.remotePath.replace(/\/+$/, "");
  }

  private resolveSafe(relativePath: string): string {
    const resolved = path.posix.resolve(this.remotePath, relativePath);
    if (!resolved.startsWith(this.remotePath)) {
      throw new Error("Path traversal detected — access denied");
    }
    return resolved;
  }

  private async withConnection<T>(
    fn: (sftp: SftpClient) => Promise<T>,
  ): Promise<T> {
    const sftp = new SftpClient();
    try {
      await sftp.connect({
        host: this.config.host,
        port: this.config.port,
        username: this.config.username,
        password: this.config.password,
        ...(this.config.privateKey ? { privateKey: this.config.privateKey } : {}),
      });
      return await fn(sftp);
    } finally {
      await sftp.end();
    }
  }

  async readFile(relativePath: string): Promise<string> {
    const remotePath = this.resolveSafe(relativePath);
    return this.withConnection(async (sftp) => {
      const buffer = (await sftp.get(remotePath)) as Buffer;
      return buffer.toString("utf-8");
    });
  }

  async writeFile(relativePath: string, content: string): Promise<void> {
    const remotePath = this.resolveSafe(relativePath);
    return this.withConnection(async (sftp) => {
      // Create .bak backup if file exists
      const exists = await sftp.exists(remotePath);
      if (exists) {
        const original = (await sftp.get(remotePath)) as Buffer;
        await sftp.put(Buffer.from(original), remotePath + ".bak");
      }
      await sftp.put(Buffer.from(content, "utf-8"), remotePath);
    });
  }

  async listFiles(pattern?: string): Promise<string[]> {
    return this.withConnection(async (sftp) => {
      const results: string[] = [];

      const walk = async (dir: string, base: string): Promise<void> => {
        const entries = (await sftp.list(dir)) as SftpFileInfo[];
        for (const entry of entries) {
          if (entry.name.startsWith(".")) continue;
          const rel = base ? `${base}/${entry.name}` : entry.name;
          if (entry.type === "d") {
            await walk(`${dir}/${entry.name}`, rel);
          } else {
            if (!pattern || matchGlob(entry.name, pattern)) {
              results.push(rel);
            }
          }
        }
      };

      await walk(this.remotePath, "");
      return results;
    });
  }

  async fileExists(relativePath: string): Promise<boolean> {
    try {
      const remotePath = this.resolveSafe(relativePath);
      return this.withConnection(async (sftp) => {
        const result = await sftp.exists(remotePath);
        return result !== false;
      });
    } catch {
      return false;
    }
  }
}

function matchGlob(filename: string, pattern: string): boolean {
  const regex = new RegExp(
    "^" + pattern.replace(/\./g, "\\.").replace(/\*/g, ".*") + "$",
  );
  return regex.test(filename);
}

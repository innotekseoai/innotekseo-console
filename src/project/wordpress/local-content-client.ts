// src/project/wordpress/local-content-client.ts
import { execSync } from "node:child_process";

export interface WPPost {
  ID: number;
  post_title: string;
  post_name: string;
  post_content: string;
  post_type: string;
  post_status: string;
  post_date?: string;
}

export interface WPPostListItem {
  ID: number;
  post_title: string;
  post_name: string;
  post_type: string;
  post_status: string;
  post_date?: string;
}

export interface CreatePostData {
  post_title: string;
  post_content: string;
  post_type: string;
  post_status: string;
}

export interface UpdatePostData {
  post_title?: string;
  post_content?: string;
  post_status?: string;
}

function escapeShellArg(arg: string): string {
  return "'" + arg.replace(/'/g, "'\\''") + "'";
}

export class LocalContentClient {
  readonly directory: string;
  readonly wpCliPrefix: string;

  constructor(directory: string, wpCliPrefix: string = "wp") {
    this.directory = directory;
    this.wpCliPrefix = wpCliPrefix;
  }

  private exec(command: string): string {
    const result = execSync(command, {
      cwd: this.directory,
      encoding: "utf-8",
      timeout: 30000,
    });
    return result;
  }

  async listPosts(postType: string): Promise<WPPostListItem[]> {
    const output = this.exec(
      `${this.wpCliPrefix} post list --post_type=${postType} --format=json --fields=ID,post_title,post_name,post_type,post_status,post_date`,
    );
    return JSON.parse(output) as WPPostListItem[];
  }

  async getPost(id: number): Promise<WPPost> {
    const output = this.exec(`${this.wpCliPrefix} post get ${id} --format=json`);
    return JSON.parse(output) as WPPost;
  }

  async createPost(data: CreatePostData): Promise<number> {
    const parts = [
      `${this.wpCliPrefix} post create`,
      `--post_title=${escapeShellArg(data.post_title)}`,
      `--post_content=${escapeShellArg(data.post_content)}`,
      `--post_type=${data.post_type}`,
      "--post_status=draft", // SAFETY: always draft
      "--porcelain",
    ];
    const output = this.exec(parts.join(" "));
    return parseInt(output.trim(), 10);
  }

  async updatePost(id: number, data: UpdatePostData): Promise<void> {
    const parts = [`${this.wpCliPrefix} post update ${id}`];
    if (data.post_title !== undefined) {
      parts.push(`--post_title=${escapeShellArg(data.post_title)}`);
    }
    if (data.post_content !== undefined) {
      parts.push(`--post_content=${escapeShellArg(data.post_content)}`);
    }
    if (data.post_status !== undefined) {
      parts.push(`--post_status=${data.post_status}`);
    }
    this.exec(parts.join(" "));
  }

  async getMeta(postId: number, key: string): Promise<string> {
    const output = this.exec(
      `${this.wpCliPrefix} post meta get ${postId} ${key}`,
    );
    return output.trim();
  }

  async setMeta(postId: number, key: string, value: string): Promise<void> {
    this.exec(
      `${this.wpCliPrefix} post meta update ${postId} ${key} ${escapeShellArg(value)}`,
    );
  }
}

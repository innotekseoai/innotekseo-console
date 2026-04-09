// src/project/wordpress/adapter.ts
import type { ProjectAdapter, PageMeta, PostMeta, FrameworkConfig } from "../adapter.js";
import type { PageInfo, PostInfo, PageContent, MetaTags, JsonLdSchema } from "../../types/project.js";
import type { WordPressMode } from "../../types/project.js";
import type { LocalContentClient } from "./local-content-client.js";
import type { RemoteContentClient } from "./remote-content-client.js";
import type { FileClient } from "./local-file-client.js";
import type { SEOPlugin } from "./seo-plugins/index.js";
import path from "node:path";

export interface WordPressAdapterOptions {
  mode: WordPressMode;
  directory: string;
  version: string;
  themeName: string;
  localContent?: LocalContentClient;
  remoteContent?: RemoteContentClient;
  fileClient: FileClient | null;
  seoPlugin: SEOPlugin;
}

export class WordPressAdapter implements ProjectAdapter {
  readonly framework = "wordpress" as const;
  readonly version: string;

  private readonly directory: string;
  private readonly localContent?: LocalContentClient;
  private readonly remoteContent?: RemoteContentClient;
  private readonly fileClient: FileClient | null;
  private readonly seoPlugin: SEOPlugin;

  constructor(options: WordPressAdapterOptions) {
    this.directory = options.directory;
    this.version = options.version;
    this.localContent = options.localContent;
    this.remoteContent = options.remoteContent;
    this.fileClient = options.fileClient;
    this.seoPlugin = options.seoPlugin;
  }

  // ─── Discovery ───────────────────────────────────────────────────────────

  async getPages(): Promise<PageInfo[]> {
    if (this.localContent) {
      const posts = await this.localContent.listPosts("page");
      return posts.map((p) => ({
        id: String(p.ID),
        path: `/${p.post_name}`,
        title: p.post_title,
        hasSchema: false,
        issues: [],
      }));
    }

    if (this.remoteContent) {
      const posts = await this.remoteContent.listPosts("page");
      return posts.map((p) => ({
        id: String(p.id),
        path: `/${p.slug}`,
        title: p.title.rendered,
        hasSchema: false,
        issues: [],
      }));
    }

    return [];
  }

  async getBlogPosts(): Promise<PostInfo[]> {
    if (this.localContent) {
      const posts = await this.localContent.listPosts("post");
      return posts.map((p) => ({
        id: String(p.ID),
        path: `/${p.post_name}`,
        title: p.post_title,
        hasSchema: false,
        issues: [],
        date: p.post_date,
      }));
    }

    if (this.remoteContent) {
      const posts = await this.remoteContent.listPosts("post");
      return posts.map((p) => ({
        id: String(p.id),
        path: `/${p.slug}`,
        title: p.title.rendered,
        hasSchema: false,
        issues: [],
        date: p.date,
      }));
    }

    return [];
  }

  getContentDir(): string {
    return path.join(this.directory, "wp-content");
  }

  // ─── Content CRUD ────────────────────────────────────────────────────────

  async readPage(id: string): Promise<PageContent> {
    const numericId = parseInt(id, 10);

    if (this.localContent) {
      const post = await this.localContent.getPost(numericId);
      return {
        id,
        path: `/${post.post_name}`,
        raw: post.post_content,
        body: post.post_content,
      };
    }

    if (this.remoteContent) {
      const post = await this.remoteContent.getPost(numericId, "page");
      return {
        id,
        path: `/${post.slug}`,
        raw: post.content.rendered,
        body: post.content.rendered,
      };
    }

    throw new Error(`Cannot read page ${id}: no content client configured`);
  }

  async writePage(id: string, content: string): Promise<void> {
    const numericId = parseInt(id, 10);

    if (this.localContent) {
      await this.localContent.updatePost(numericId, { post_content: content });
      return;
    }

    if (this.remoteContent) {
      await this.remoteContent.updatePost(numericId, "page", { content });
      return;
    }

    throw new Error(`Cannot write page ${id}: no content client configured`);
  }

  async createPage(meta: PageMeta, body: string): Promise<string> {
    if (this.localContent) {
      const newId = await this.localContent.createPost({
        post_title: meta.title,
        post_content: body,
        post_type: "page",
        post_status: "draft",
      });
      return String(newId);
    }

    if (this.remoteContent) {
      const newId = await this.remoteContent.createPost({
        title: meta.title,
        content: body,
        type: "page",
        status: "draft",
      });
      return String(newId);
    }

    throw new Error("Cannot create page: no content client configured");
  }

  async createBlogPost(meta: PostMeta, content: string): Promise<string> {
    if (this.localContent) {
      const newId = await this.localContent.createPost({
        post_title: meta.title,
        post_content: content,
        post_type: "post",
        post_status: "draft",
      });
      return String(newId);
    }

    if (this.remoteContent) {
      const newId = await this.remoteContent.createPost({
        title: meta.title,
        content,
        type: "post",
        status: "draft",
      });
      return String(newId);
    }

    throw new Error("Cannot create blog post: no content client configured");
  }

  // ─── SEO ─────────────────────────────────────────────────────────────────

  async getMetaTags(id: string): Promise<MetaTags> {
    const numericId = parseInt(id, 10);

    if (this.localContent) {
      const args = this.seoPlugin.getMetaReadArgs(numericId);
      const values = await Promise.all(
        args.map((a) => this.localContent!.getMeta(a.postId, a.key)),
      );
      const [title = "", description = ""] = values;
      return { title, description };
    }

    if (this.remoteContent) {
      const rawMeta = await this.remoteContent.getMeta(numericId, "page");
      const parsed = this.seoPlugin.parseRestMeta(rawMeta);
      return { title: parsed.title, description: parsed.description };
    }

    return { title: "", description: "" };
  }

  async setMetaTags(id: string, meta: MetaTags): Promise<void> {
    const numericId = parseInt(id, 10);
    const seoMeta = { title: meta.title, description: meta.description };

    if (this.localContent) {
      const args = this.seoPlugin.getMetaWriteArgs(numericId, seoMeta);
      await Promise.all(
        args.map((a) => this.localContent!.setMeta(a.postId, a.key, a.value)),
      );
      return;
    }

    if (this.remoteContent) {
      const fields = this.seoPlugin.getRestMetaFields(seoMeta);
      await this.remoteContent.updateMeta(numericId, "page", fields);
      return;
    }

    throw new Error("Cannot set meta tags: no content client configured");
  }

  async getSchemaMarkup(_id: string): Promise<JsonLdSchema[]> {
    if (!this.fileClient) {
      throw new Error("File client not available");
    }
    // Schema markup stored in theme's functions.php or a dedicated file
    // Return empty array by default — schema injection is write-only in this implementation
    return [];
  }

  async setSchemaMarkup(id: string, schemas: JsonLdSchema[]): Promise<void> {
    if (!this.fileClient) {
      throw new Error("File client not available");
    }
    const snippet = this.seoPlugin.getSchemaInjectionSnippet(schemas);
    const filePath = `innotekseo-schema-${id}.php`;
    await this.fileClient.writeFile(filePath, `<?php\n${snippet}\n`);
  }

  // ─── Framework ───────────────────────────────────────────────────────────

  getBuildCommand(): string {
    return "";
  }

  getDevCommand(): string {
    return "";
  }

  async getConfig(): Promise<FrameworkConfig> {
    return {
      framework: "wordpress",
      version: this.version,
      buildCommand: this.getBuildCommand(),
      devCommand: this.getDevCommand(),
      outputDir: this.directory,
      contentDirs: [path.join(this.directory, "wp-content")],
    };
  }
}

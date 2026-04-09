import type {
  Framework,
  PageInfo,
  PostInfo,
  PageContent,
  MetaTags,
  JsonLdSchema,
} from "../types/project.js";

export interface PageMeta {
  title: string;
  description: string;
  path: string;
}

export interface PostMeta extends PageMeta {
  date?: string;
  category?: string;
  tags?: string[];
}

export interface FrameworkConfig {
  framework: Framework;
  version: string;
  buildCommand: string;
  devCommand: string;
  outputDir: string;
  contentDirs?: string[];
}

export interface ProjectAdapter {
  readonly framework: Framework;
  readonly version: string;

  // Discovery
  getPages(): Promise<PageInfo[]>;
  getBlogPosts(): Promise<PostInfo[]>;
  getContentDir(): string;

  // Content CRUD
  readPage(id: string): Promise<PageContent>;
  writePage(id: string, content: string): Promise<void>;
  createPage(meta: PageMeta, body: string): Promise<string>;
  createBlogPost(meta: PostMeta, content: string): Promise<string>;

  // SEO
  getMetaTags(id: string): Promise<MetaTags>;
  setMetaTags(id: string, meta: MetaTags): Promise<void>;
  getSchemaMarkup(id: string): Promise<JsonLdSchema[]>;
  setSchemaMarkup(id: string, schemas: JsonLdSchema[]): Promise<void>;

  // Framework
  getBuildCommand(): string;
  getDevCommand(): string;
  getConfig(): Promise<FrameworkConfig>;
}

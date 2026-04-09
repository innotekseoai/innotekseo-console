export type Framework = "html" | "astro" | "nextjs" | "wordpress";
export type WordPressMode = "local" | "remote-api" | "remote-api-sftp";

export interface ProjectConfig {
  id: string;
  name: string;
  directory: string;
  framework: Framework;
  liveUrl?: string;
  wordpressMode?: WordPressMode;
  createdAt: number;
  updatedAt: number;
}

export interface PageInfo {
  id: string;
  path: string;
  title: string;
  description?: string;
  geoScore?: number;
  hasSchema: boolean;
  issues: string[];
}

export interface PostInfo extends PageInfo {
  date?: string;
  category?: string;
  tags?: string[];
}

export interface PageContent {
  id: string;
  path: string;
  raw: string;
  frontmatter?: Record<string, unknown>;
  body: string;
}

export interface MetaTags {
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  canonical?: string;
}

export interface JsonLdSchema {
  type: string;
  data: Record<string, unknown>;
}

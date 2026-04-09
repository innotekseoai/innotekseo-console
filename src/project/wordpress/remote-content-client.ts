// src/project/wordpress/remote-content-client.ts

export interface WPRestPost {
  id: number;
  title: { rendered: string };
  content: { rendered: string };
  slug: string;
  status: string;
  type: string;
  date?: string;
  meta?: Record<string, unknown>;
}

export interface RestCreatePostData {
  title: string;
  content: string;
  type: string;
  status: string;
}

export interface RestUpdatePostData {
  title?: string;
  content?: string;
  status?: string;
}

function postTypeToEndpoint(postType: string): string {
  switch (postType) {
    case "page":
      return "pages";
    case "post":
    default:
      return "posts";
  }
}

export class RemoteContentClient {
  readonly siteUrl: string;
  private readonly authHeader: string;

  constructor(siteUrl: string, username: string, applicationPassword: string) {
    this.siteUrl = siteUrl.replace(/\/+$/, "");
    const credentials = Buffer.from(`${username}:${applicationPassword}`).toString("base64");
    this.authHeader = `Basic ${credentials}`;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: this.authHeader,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  private async request<T>(url: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(url, {
      ...options,
      headers: this.headers(options.headers as Record<string, string> | undefined),
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(`WordPress REST API error ${response.status}: ${text}`);
    }
    return (await response.json()) as T;
  }

  async listPosts(postType: string, page = 1, perPage = 100): Promise<WPRestPost[]> {
    const endpoint = postTypeToEndpoint(postType);
    return this.request<WPRestPost[]>(
      `${this.siteUrl}/wp-json/wp/v2/${endpoint}?per_page=${perPage}&page=${page}`,
    );
  }

  async getPost(id: number, postType: string): Promise<WPRestPost> {
    const endpoint = postTypeToEndpoint(postType);
    try {
      return await this.request<WPRestPost>(
        `${this.siteUrl}/wp-json/wp/v2/${endpoint}/${id}`,
      );
    } catch {
      throw new Error(`Failed to fetch post ${id}`);
    }
  }

  async createPost(data: RestCreatePostData): Promise<number> {
    const endpoint = postTypeToEndpoint(data.type);
    const result = await this.request<{ id: number }>(
      `${this.siteUrl}/wp-json/wp/v2/${endpoint}`,
      {
        method: "POST",
        body: JSON.stringify({
          title: data.title,
          content: data.content,
          status: "draft", // SAFETY: always draft
        }),
      },
    );
    return result.id;
  }

  async updatePost(
    id: number,
    postType: string,
    data: RestUpdatePostData,
  ): Promise<void> {
    const endpoint = postTypeToEndpoint(postType);
    await this.request(
      `${this.siteUrl}/wp-json/wp/v2/${endpoint}/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
    );
  }

  async getMeta(
    id: number,
    postType: string,
  ): Promise<Record<string, unknown>> {
    const post = await this.request<WPRestPost>(
      `${this.siteUrl}/wp-json/wp/v2/${postTypeToEndpoint(postType)}/${id}`,
    );
    return (post.meta as Record<string, unknown>) ?? {};
  }

  async updateMeta(
    id: number,
    postType: string,
    meta: Record<string, string>,
  ): Promise<void> {
    const endpoint = postTypeToEndpoint(postType);
    await this.request(
      `${this.siteUrl}/wp-json/wp/v2/${endpoint}/${id}`,
      {
        method: "PUT",
        body: JSON.stringify({ meta }),
      },
    );
  }
}

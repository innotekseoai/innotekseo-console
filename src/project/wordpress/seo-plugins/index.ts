// src/project/wordpress/seo-plugins/index.ts
import type { JsonLdSchema } from "../../../types/project.js";

export interface MetaReadArg {
  key: string;
  postId: number;
}

export interface MetaWriteArg {
  key: string;
  value: string;
  postId: number;
}

export interface SEOMeta {
  title: string;
  description: string;
}

export interface SEOPlugin {
  readonly name: string;
  readonly titleKey: string;
  readonly descriptionKey: string;

  getMetaReadArgs(postId: number): MetaReadArg[];
  getMetaWriteArgs(postId: number, meta: SEOMeta): MetaWriteArg[];
  getRestMetaFields(meta: SEOMeta): Record<string, string>;
  parseRestMeta(meta: Record<string, unknown>): SEOMeta;
  getSchemaInjectionSnippet(schemas: JsonLdSchema[]): string;
}

abstract class BaseSEOPlugin implements SEOPlugin {
  abstract readonly name: string;
  abstract readonly titleKey: string;
  abstract readonly descriptionKey: string;

  getMetaReadArgs(postId: number): MetaReadArg[] {
    if (!this.titleKey || !this.descriptionKey) return [];
    return [
      { key: this.titleKey, postId },
      { key: this.descriptionKey, postId },
    ];
  }

  getMetaWriteArgs(postId: number, meta: SEOMeta): MetaWriteArg[] {
    if (!this.titleKey || !this.descriptionKey) return [];
    return [
      { key: this.titleKey, value: meta.title, postId },
      { key: this.descriptionKey, value: meta.description, postId },
    ];
  }

  getRestMetaFields(meta: SEOMeta): Record<string, string> {
    if (!this.titleKey || !this.descriptionKey) return {};
    return {
      [this.titleKey]: meta.title,
      [this.descriptionKey]: meta.description,
    };
  }

  parseRestMeta(meta: Record<string, unknown>): SEOMeta {
    if (!this.titleKey || !this.descriptionKey) {
      return { title: "", description: "" };
    }
    return {
      title: (meta[this.titleKey] as string) ?? "",
      description: (meta[this.descriptionKey] as string) ?? "",
    };
  }

  getSchemaInjectionSnippet(schemas: JsonLdSchema[]): string {
    const jsonBlocks = schemas
      .map((s) => {
        const data = { "@context": "https://schema.org", "@type": s.type, ...s.data };
        return JSON.stringify(data);
      })
      .join("\\n");

    return `// InnotekSEO schema injection
add_action('wp_head', function() {
  echo '<script type="application/ld+json">${jsonBlocks}</script>';
});`;
  }
}

export class YoastPlugin extends BaseSEOPlugin {
  readonly name = "yoast";
  readonly titleKey = "_yoast_wpseo_title";
  readonly descriptionKey = "_yoast_wpseo_metadesc";
}

export class RankMathPlugin extends BaseSEOPlugin {
  readonly name = "rankmath";
  readonly titleKey = "rank_math_title";
  readonly descriptionKey = "rank_math_description";
}

export class AIOSEOPlugin extends BaseSEOPlugin {
  readonly name = "aioseo";
  readonly titleKey = "_aioseo_title";
  readonly descriptionKey = "_aioseo_description";
}

export class NoSEOPlugin extends BaseSEOPlugin {
  readonly name = "none";
  readonly titleKey = "";
  readonly descriptionKey = "";
}

export type SEOPluginName = "yoast" | "rankmath" | "aioseo" | "none";

export function createSEOPlugin(name: SEOPluginName): SEOPlugin {
  switch (name) {
    case "yoast":
      return new YoastPlugin();
    case "rankmath":
      return new RankMathPlugin();
    case "aioseo":
      return new AIOSEOPlugin();
    case "none":
      return new NoSEOPlugin();
  }
}

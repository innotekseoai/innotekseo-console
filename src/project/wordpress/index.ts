// src/project/wordpress/index.ts
import type { WordPressMode } from "../../types/project.js";
import type { SEOPluginName } from "./seo-plugins/index.js";
import type { SftpConfig } from "./remote-file-client.js";
import { WordPressAdapter } from "./adapter.js";
import { LocalContentClient } from "./local-content-client.js";
import { RemoteContentClient } from "./remote-content-client.js";
import { LocalFileClient } from "./local-file-client.js";
import { RemoteFileClient } from "./remote-file-client.js";
import { createSEOPlugin } from "./seo-plugins/index.js";
import {
  detectWpCliPrefix,
  detectSEOPlugin,
  detectActiveTheme,
  detectWordPressVersion,
} from "./detect.js";

export interface WordPressAdapterConfig {
  mode: WordPressMode;
  // Remote auth
  username?: string;
  applicationPassword?: string;
  // Overrides (skip auto-detection)
  themeName?: string;
  wpCliPrefix?: string;
  seoPlugin?: SEOPluginName;
  version?: string;
  // SFTP config for remote-api-sftp mode
  sftp?: SftpConfig;
}

export function createWordPressAdapter(
  directoryOrUrl: string,
  config: WordPressAdapterConfig,
): WordPressAdapter {
  const isLocal = config.mode === "local";

  // Detect or use provided values
  const wpCliPrefix = isLocal
    ? (config.wpCliPrefix ?? detectWpCliPrefix(directoryOrUrl) ?? "wp")
    : "wp";

  const seoPluginName = config.seoPlugin ?? (isLocal ? detectSEOPlugin(directoryOrUrl) : "none");
  const seoPlugin = createSEOPlugin(seoPluginName);

  const themeName = config.themeName ??
    (isLocal ? detectActiveTheme(directoryOrUrl, wpCliPrefix) : null) ??
    "unknown";

  const version = config.version ??
    (isLocal ? detectWordPressVersion(directoryOrUrl) : null) ??
    "unknown";

  // Build content client
  let localContent: LocalContentClient | undefined;
  let remoteContent: RemoteContentClient | undefined;

  if (isLocal) {
    localContent = new LocalContentClient(directoryOrUrl, wpCliPrefix);
  } else if (config.username && config.applicationPassword) {
    remoteContent = new RemoteContentClient(
      directoryOrUrl,
      config.username,
      config.applicationPassword,
    );
  }

  // Build file client
  let fileClient: LocalFileClient | RemoteFileClient | null = null;

  if (isLocal) {
    fileClient = new LocalFileClient(directoryOrUrl, themeName);
  } else if (config.mode === "remote-api-sftp" && config.sftp) {
    fileClient = new RemoteFileClient(config.sftp);
  }

  return new WordPressAdapter({
    mode: config.mode,
    directory: directoryOrUrl,
    version,
    themeName,
    localContent,
    remoteContent,
    fileClient,
    seoPlugin,
  });
}

// Re-exports
export { WordPressAdapter } from "./adapter.js";
export type { WordPressAdapterOptions } from "./adapter.js";
export { LocalContentClient } from "./local-content-client.js";
export { RemoteContentClient } from "./remote-content-client.js";
export { LocalFileClient } from "./local-file-client.js";
export type { FileClient } from "./local-file-client.js";
export { RemoteFileClient } from "./remote-file-client.js";
export type { SftpConfig } from "./remote-file-client.js";
export {
  detectWpCliPrefix,
  detectSEOPlugin,
  detectActiveTheme,
  detectWordPressVersion,
} from "./detect.js";
export {
  createSEOPlugin,
  YoastPlugin,
  RankMathPlugin,
  AIOSEOPlugin,
  NoSEOPlugin,
} from "./seo-plugins/index.js";
export type { SEOPlugin, SEOPluginName } from "./seo-plugins/index.js";

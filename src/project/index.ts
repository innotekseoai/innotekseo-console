import { detectFramework, type DetectionResult } from "./detector.js";
import type { ProjectAdapter } from "./adapter.js";
import { StaticHtmlAdapter } from "./html-adapter.js";
import { AstroAdapter } from "./astro-adapter.js";
import { NextjsAdapter } from "./nextjs-adapter.js";
import { buildContextMap } from "./context-map.js";
import { createFsTools } from "../tools/fs.js";
import { createScanTool } from "../tools/scan.js";
import { createGitTools } from "../tools/git.js";
import { Sandbox } from "../security/sandbox.js";
import { createProjectDb, type ProjectDb } from "../store/db.js";
import type { RegisteredTool } from "../tools/registry.js";
import path from "node:path";

export interface ProjectContext {
  adapter: ProjectAdapter;
  detection: DetectionResult;
  contextMap: string;
  tools: RegisteredTool[];
  db: ProjectDb;
  sandbox: Sandbox;
}

export async function createProjectContext(
  directory: string,
  projectName: string,
): Promise<ProjectContext | null> {
  const detection = await detectFramework(directory);

  if (!detection.framework) {
    return null;
  }

  let adapter: ProjectAdapter;
  switch (detection.framework) {
    case "html":
      adapter = new StaticHtmlAdapter(directory);
      break;
    case "astro":
      adapter = new AstroAdapter(directory);
      break;
    case "nextjs":
      adapter = new NextjsAdapter(directory);
      break;
    case "wordpress": {
      const { createWordPressAdapter } = await import("./wordpress/index.js");
      adapter = createWordPressAdapter(directory, { mode: "local" });
      break;
    }
    default:
      return null;
  }

  const sandbox = new Sandbox(directory);
  const dbDir = path.join(directory, ".innotekseo");
  const db = createProjectDb(dbDir);

  const fsTools = createFsTools(sandbox);
  const scanTool = createScanTool(adapter, db);
  const gitTools = createGitTools(directory);

  const contextMap = await buildContextMap(projectName, adapter);

  return {
    adapter,
    detection,
    contextMap,
    tools: [...fsTools, scanTool, ...gitTools],
    db,
    sandbox,
  };
}

// Re-export key types and functions
export { detectFramework } from "./detector.js";
export type { DetectionResult } from "./detector.js";
export type { ProjectAdapter, PageMeta, PostMeta, FrameworkConfig } from "./adapter.js";
export { StaticHtmlAdapter } from "./html-adapter.js";
export { AstroAdapter } from "./astro-adapter.js";
export { NextjsAdapter, parseAppRouterMetadata, parsePagesRouterHead } from "./nextjs-adapter.js";
export { buildContextMap } from "./context-map.js";
export { createWordPressAdapter, WordPressAdapter } from "./wordpress/index.js";

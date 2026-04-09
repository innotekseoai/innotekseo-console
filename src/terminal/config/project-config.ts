import fs from "node:fs";
import path from "node:path";
import { DEFAULT_PROJECT_CONFIG, type ProjectConfig } from "./types.js";

function configPath(projectDir: string): string {
  return path.join(projectDir, ".innotekseo", "config.json");
}

export function loadProjectConfig(projectDir: string): ProjectConfig {
  const file = configPath(projectDir);
  try {
    if (!fs.existsSync(file)) return { ...DEFAULT_PROJECT_CONFIG };
    const raw = fs.readFileSync(file, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ProjectConfig>;
    return { ...DEFAULT_PROJECT_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_PROJECT_CONFIG };
  }
}

export function saveProjectConfig(projectDir: string, config: ProjectConfig): void {
  const dir = path.join(projectDir, ".innotekseo");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(configPath(projectDir), JSON.stringify(config, null, 2) + "\n", "utf-8");
}

export function projectConfigExists(projectDir: string): boolean {
  return fs.existsSync(configPath(projectDir));
}

import fs from "node:fs";
import path from "node:path";
import { DEFAULT_GLOBAL_CONFIG, type GlobalConfig } from "./types.js";

function configDir(homeDir: string): string {
  return path.join(homeDir, ".innotekseo");
}

function configPath(homeDir: string): string {
  return path.join(configDir(homeDir), "config.json");
}

export function loadGlobalConfig(homeDir?: string): GlobalConfig {
  const home = homeDir ?? (process.env["HOME"] || process.env["USERPROFILE"] || "");
  const file = configPath(home);
  try {
    if (!fs.existsSync(file)) return { ...DEFAULT_GLOBAL_CONFIG };
    const raw = fs.readFileSync(file, "utf-8");
    const parsed = JSON.parse(raw) as Partial<GlobalConfig>;
    return { ...DEFAULT_GLOBAL_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_GLOBAL_CONFIG };
  }
}

export function saveGlobalConfig(homeDir: string, config: GlobalConfig): void {
  const dir = configDir(homeDir);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(configPath(homeDir), JSON.stringify(config, null, 2) + "\n", "utf-8");
}

export function globalConfigExists(homeDir?: string): boolean {
  const home = homeDir ?? (process.env["HOME"] || process.env["USERPROFILE"] || "");
  return fs.existsSync(configPath(home));
}

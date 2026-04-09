// src/project/wordpress/detect.ts
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { SEOPluginName } from "./seo-plugins/index.js";

export function detectWpCliPrefix(directory: string): string | null {
  // Check for DDEV
  if (fs.existsSync(path.join(directory, ".ddev"))) {
    return "ddev wp";
  }

  // Check for wp-env
  if (fs.existsSync(path.join(directory, ".wp-env.json"))) {
    return "npx wp-env run cli wp";
  }

  // Check for docker-compose with WordPress
  if (
    fs.existsSync(path.join(directory, "docker-compose.yml")) ||
    fs.existsSync(path.join(directory, "docker-compose.yaml"))
  ) {
    // Could be custom Docker setup — try docker-compose exec
    try {
      execSync("docker-compose exec wordpress wp --version", {
        cwd: directory,
        encoding: "utf-8",
        timeout: 5000,
        stdio: "pipe",
      });
      return "docker-compose exec wordpress wp";
    } catch {
      // Not a WordPress Docker setup
    }
  }

  // Check for plain wp command
  try {
    execSync("wp --version", {
      cwd: directory,
      encoding: "utf-8",
      timeout: 5000,
      stdio: "pipe",
    });
    return "wp";
  } catch {
    return null;
  }
}

export function detectSEOPlugin(directory: string): SEOPluginName {
  const pluginDir = path.join(directory, "wp-content", "plugins");

  // Check for Yoast SEO
  if (fs.existsSync(path.join(pluginDir, "wordpress-seo"))) {
    return "yoast";
  }

  // Check for RankMath
  if (fs.existsSync(path.join(pluginDir, "seo-by-rank-math"))) {
    return "rankmath";
  }

  // Check for AIOSEO
  if (fs.existsSync(path.join(pluginDir, "all-in-one-seo-pack"))) {
    return "aioseo";
  }

  return "none";
}

export function detectActiveTheme(
  directory: string,
  wpCliPrefix: string,
): string | null {
  // Try WP-CLI first
  try {
    const result = execSync(`${wpCliPrefix} option get stylesheet`, {
      cwd: directory,
      encoding: "utf-8",
      timeout: 10000,
      stdio: "pipe",
    });
    return result.trim();
  } catch {
    // WP-CLI not available — fallback
  }

  // Fallback: list directories in wp-content/themes/
  const themesDir = path.join(directory, "wp-content", "themes");
  if (!fs.existsSync(themesDir)) {
    return null;
  }

  try {
    const entries = fs.readdirSync(themesDir, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith("."));
    if (dirs.length > 0 && dirs[0]) {
      return dirs[0].name;
    }
  } catch {
    // unreadable
  }

  return null;
}

export function detectWordPressVersion(directory: string): string | null {
  const versionFile = path.join(directory, "wp-includes", "version.php");
  if (!fs.existsSync(versionFile)) {
    return null;
  }

  try {
    const content = fs.readFileSync(versionFile, "utf-8");
    const match = content.match(/\$wp_version\s*=\s*'([^']+)'/);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

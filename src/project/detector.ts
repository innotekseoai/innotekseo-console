import fs from "node:fs";
import path from "node:path";
import type { Framework } from "../types/project.js";

export interface DetectionResult {
  framework: Framework | null;
  confidence: number;
  version: string | null;
  evidence: string;
}

interface Candidate {
  framework: Framework;
  confidence: number;
  version: string | null;
  evidence: string;
}

export async function detectFramework(directory: string): Promise<DetectionResult> {
  const candidates: Candidate[] = [];

  // Priority 1: package.json dependencies
  const pkgPath = path.join(directory, "package.json");
  if (fs.existsSync(pkgPath)) {
    try {
      const raw = fs.readFileSync(pkgPath, "utf-8");
      const pkg = JSON.parse(raw) as Record<string, Record<string, string> | undefined>;
      const deps = { ...pkg["dependencies"], ...pkg["devDependencies"] };

      if (deps["astro"]) {
        candidates.push({
          framework: "astro",
          confidence: 0.95,
          version: deps["astro"] ?? null,
          evidence: "package.json contains astro dependency",
        });
      }
      if (deps["next"]) {
        candidates.push({
          framework: "nextjs",
          confidence: 0.95,
          version: deps["next"] ?? null,
          evidence: "package.json contains next dependency",
        });
      }
    } catch {
      // invalid package.json — skip
    }
  }

  // Priority 2: Marker files
  const astroConfigs = ["astro.config.mjs", "astro.config.mts", "astro.config.js", "astro.config.ts"];
  for (const configFile of astroConfigs) {
    if (fs.existsSync(path.join(directory, configFile))) {
      candidates.push({
        framework: "astro",
        confidence: 0.8,
        version: null,
        evidence: `Found ${configFile}`,
      });
      break;
    }
  }

  const nextConfigs = ["next.config.js", "next.config.mjs", "next.config.ts"];
  for (const configFile of nextConfigs) {
    if (fs.existsSync(path.join(directory, configFile))) {
      candidates.push({
        framework: "nextjs",
        confidence: 0.8,
        version: null,
        evidence: `Found ${configFile}`,
      });
      break;
    }
  }

  if (fs.existsSync(path.join(directory, "wp-config.php"))) {
    candidates.push({
      framework: "wordpress",
      confidence: 0.9,
      version: null,
      evidence: "Found wp-config.php",
    });
  }

  // Priority 3: HTML files in root
  try {
    const entries = fs.readdirSync(directory);
    const htmlFiles = entries.filter((e) => e.endsWith(".html"));
    if (htmlFiles.length > 0) {
      candidates.push({
        framework: "html",
        confidence: Math.min(0.6 + htmlFiles.length * 0.05, 0.85),
        version: null,
        evidence: `Found ${htmlFiles.length} .html files in root`,
      });
    }
  } catch {
    // unreadable directory
  }

  // Return highest confidence candidate
  if (candidates.length === 0) {
    return { framework: null, confidence: 0, version: null, evidence: "No framework detected" };
  }

  candidates.sort((a, b) => b.confidence - a.confidence);
  const best = candidates[0]!;
  return {
    framework: best.framework,
    confidence: best.confidence,
    version: best.version,
    evidence: best.evidence,
  };
}

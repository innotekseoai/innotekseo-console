import { ask, askChoice, askConfirm, printSuccess, printError, printInfo } from "../prompts.js";
import { detectFramework } from "../../../project/detector.js";
import type { ProjectConfig } from "../../config/types.js";
import path from "node:path";
import fs from "node:fs";

function guessProjectName(directory: string): string {
  try {
    const pkgPath = path.join(directory, "package.json");
    if (fs.existsSync(pkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8")) as { name?: string };
      if (pkg.name) return pkg.name.replace(/^@[^/]+\//, "");
    }
  } catch { /* ignore */ }
  return path.basename(directory);
}

export async function detectProjectStep(
  directory: string,
  config: ProjectConfig,
): Promise<ProjectConfig> {
  printInfo("Detecting your project...");
  console.log("");

  const detection = await detectFramework(directory);
  const name = guessProjectName(directory);

  if (detection.framework) {
    printSuccess(`Framework detected: ${detection.framework}${detection.version ? ` (${detection.version})` : ""}`);
    printSuccess(`Project name: ${name}`);
    printSuccess(`Directory: ${directory}`);
    console.log("");

    const correct = await askConfirm("Is this correct?", true);
    if (correct) {
      // Ask for brand display name (used in seo.md, H1 rules, etc.)
      const defaultBrand = name.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      const brandName = await ask("Brand/business display name", defaultBrand);
      return { ...config, projectName: name, brandName: brandName || defaultBrand, framework: detection.framework };
    }
  } else {
    printError("Could not detect framework automatically.");
    console.log("");
  }

  const framework = await askChoice("What framework are you using?", [
    { name: "html", hint: "Static HTML" },
    { name: "astro", hint: "Astro" },
    { name: "nextjs", hint: "Next.js" },
    { name: "wordpress", hint: "WordPress" },
  ]);

  const defaultBrand = name.split(/[-_]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const brandName = await ask("Brand/business display name", defaultBrand);
  return { ...config, projectName: name, brandName: brandName || defaultBrand, framework };
}

import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { loadGlobalConfig, saveGlobalConfig, globalConfigExists } from "../config/global-config.js";
import { loadProjectConfig, saveProjectConfig, projectConfigExists } from "../config/project-config.js";
import type { ProjectConfig } from "../config/types.js";
import type { GlobalDb } from "../../store/db.js";
import { Keychain } from "../../security/keychain.js";

import { welcomeStep } from "./steps/welcome.js";
import { pickProviderStep } from "./steps/pick-provider.js";
import { enterApiKeyStep } from "./steps/enter-api-key.js";
import { enterInnotekseoKeyStep } from "./steps/enter-innotekseo-key.js";
import { detectProjectStep } from "./steps/detect-project.js";
import { setLiveUrlStep } from "./steps/set-live-url.js";
import { chooseAgentModeStep } from "./steps/choose-agent-mode.js";
import { printSuccess, printDivider } from "./prompts.js";

export type OnboardingPath = "full" | "rekey" | "project" | "skip";

export function determineOnboardingPath(
  hasGlobalConfig: boolean,
  hasApiKey: boolean,
  hasProjectConfig: boolean,
): OnboardingPath {
  if (!hasGlobalConfig) return "full";
  if (!hasApiKey) return "rekey";
  if (!hasProjectConfig) return "project";
  return "skip";
}

export interface WizardResult {
  provider: string;
  model: string;
  agentMode: "supervised" | "autopilot";
  projectName: string;
  framework: string;
  liveUrl: string;
}

export async function runOnboardingWizard(
  projectDir: string,
  globalDb: GlobalDb,
): Promise<WizardResult> {
  const homeDir = os.homedir();
  const hasGlobal = globalConfigExists(homeDir);
  const keychain = new Keychain(globalDb);

  let globalConfig = loadGlobalConfig(homeDir);
  const hasKey = await keychain.hasApiKey(globalConfig.provider);
  const hasProject = projectConfigExists(projectDir);

  const onboardingPath = determineOnboardingPath(hasGlobal, hasKey, hasProject);

  if (onboardingPath === "full") {
    await welcomeStep();
    globalConfig = await pickProviderStep(globalConfig);

    let keyOk = false;
    while (!keyOk) {
      keyOk = await enterApiKeyStep(globalConfig.provider, globalConfig.model, globalDb);
    }

    globalConfig = await chooseAgentModeStep(globalConfig);

    // InnotekSEO MCP key (optional — enables remote SEO tools)
    const hasInnotekseoKey = await keychain.hasApiKey("innotekseo");
    if (!hasInnotekseoKey) {
      await enterInnotekseoKeyStep(globalDb);
    }

    globalConfig.completedOnboarding = true;
    saveGlobalConfig(homeDir, globalConfig);
  }

  if (onboardingPath === "rekey") {
    let keyOk = false;
    while (!keyOk) {
      keyOk = await enterApiKeyStep(globalConfig.provider, globalConfig.model, globalDb);
    }
  }

  let projectConfig = loadProjectConfig(projectDir);

  if (onboardingPath === "full" || onboardingPath === "project") {
    projectConfig = await detectProjectStep(projectDir, projectConfig);
    projectConfig = await setLiveUrlStep(projectConfig);
    saveProjectConfig(projectDir, projectConfig);

    // Scaffold INNOTEKSEO.md if no skill files exist
    scaffoldSkillFiles(projectDir, projectConfig);

    console.log("");
    printSuccess("All set! Configuration saved.");
    printDivider();
  }

  const effectiveMode = (projectConfig.agentMode || globalConfig.agentMode) as "supervised" | "autopilot";
  const effectiveModel = projectConfig.model || globalConfig.model;

  return {
    provider: globalConfig.provider,
    model: effectiveModel,
    agentMode: effectiveMode,
    projectName: projectConfig.projectName,
    framework: projectConfig.framework,
    liveUrl: projectConfig.liveUrl,
  };
}

/** Create starter skill files if none exist in the project. */
function scaffoldSkillFiles(projectDir: string, config: ProjectConfig): void {
  const parentDir = path.dirname(projectDir);
  const hasSeoMd = fs.existsSync(path.join(projectDir, "seo.md")) || fs.existsSync(path.join(parentDir, "seo.md"));

  // Create seo.md if project doesn't have one
  if (!hasSeoMd) {
    const seoPath = path.join(projectDir, "seo.md");
    fs.writeFileSync(seoPath, generateSeoMd(config), "utf-8");
    printSuccess("Created seo.md — SEO & GEO compliance skill file");
  }

  // Create INNOTEKSEO.md if not present
  const innotekseoDir = path.join(projectDir, ".innotekseo");
  const instructionsPath = path.join(innotekseoDir, "INNOTEKSEO.md");
  if (!fs.existsSync(instructionsPath)) {
    fs.mkdirSync(innotekseoDir, { recursive: true });
    fs.writeFileSync(instructionsPath, generateInnotekseoMd(config), "utf-8");
    printSuccess("Created .innotekseo/INNOTEKSEO.md — project instructions");
  }
}

function generateInnotekseoMd(config: ProjectConfig): string {
  return `# InnotekSEO Project Instructions

**Project:** ${config.projectName}
**Framework:** ${config.framework}
**URL:** ${config.liveUrl || "(not set — use /settings url)"}

## Editing Rules
- Use edit_file for all modifications (not write_file)
- Copy strings exactly — do not rewrite or SEO-optimize the user's content
- When extracting variables, update both declaration and template reference
- Make surgical edits — do not rewrite entire pages

## Notes
Add project-specific rules here (brand voice, protected content, etc).
See seo.md for the full SEO & GEO compliance skill.
`;
}

function generateSeoMd(config: ProjectConfig): string {
  const brand = config.brandName || config.projectName || "Your Brand";
  const url = config.liveUrl ? `https://${config.liveUrl}` : "https://example.com";

  return `# SEO & GEO Compliance Skill

> **This file is the authoritative reference for all SEO and GEO (Generative Engine Optimisation) rules.** Always consult this skill before creating, editing, or deleting any content page.

---

## Core Principle: Weakest-Link Grading

GEO audit tools grade entire sites but penalise based on the **weakest individual page**. A single page scoring below threshold downgrades the whole site. Every page must independently pass all checks.

---

## 1. Entity Clarity (target: every page ≥9/10)

### Mandatory on every page:
- **H1 must include the brand name** (e.g., "${brand} — Page Title", not just "Page Title")
- **Brand name appears 3+ times in visible prose** (not just in schema/meta)
- **First paragraph must contain:** brand name + industry description + location + founder/owner name
- **At least 2 verifiable facts** (prices, dates, materials, dimensions, turnaround times)

### What counts as a verifiable fact:
| Fact type | Example |
|---|---|
| Price | "from £15", "£3–£5 per unit" |
| Date | "Founded in 2022", "Last updated: March 2026" |
| Dimension | "H150mm × Ø90mm", "100mm wide" |
| Material | Specific materials used |
| Duration | "7–14 business days" |
| Contact | Phone number, email address |
| Location | City, country, "ships UK-wide" |

---

## 2. Fact Density (target: ≤150 words per fact, ideal: <80)

**Formula:** total visible words ÷ total verifiable facts = words per fact

| Page type | Target words | Min facts | Max ratio |
|---|---|---|---|
| Product page | 400–800 | 15+ | <60 |
| Collection/guide page | 400–600 | 10+ | <60 |
| Legal page | 300–500 | 5+ | <100 |
| About page | 400–800 | 10+ | <80 |
| Contact page | 150–300 | 5+ | <60 |

---

## 3. JSON-LD Schema (mandatory on every page)

### Global schema (from base layout):
Every page should inherit: Organization, Person (founder), WebSite, WebPage, BreadcrumbList

### Per-page schema:
| Page type | Required schemas |
|---|---|
| Product page | \`Product\` with \`AggregateOffer\` |
| Collection page | \`CollectionPage\` + \`ItemList\` |
| FAQ content | \`FAQPage\` with Q&A array |
| How-to content | \`HowTo\` with step array |
| Contact page | \`LocalBusiness\` |

### Schema rules:
- Prices always in local currency with numeric values
- \`availability\` use full schema.org URL
- Never output placeholder values

---

## 4. Semantic Structure

- **One H1 per page** — must include brand name
- **H2s must be self-explanatory out of context** — "Product Pricing" not just "Pricing"
- **Never skip levels** — H1→H2→H3
- Use HTML5 landmarks: \`<main>\`, \`<article>\`, \`<nav>\`

---

## 5. Image Alt Text

- Never generic ("logo", "product image")
- Format: \`"[Description] — [product type] by ${brand}"\`

---

## 6. llms.txt Maintenance

- Located at \`public/llms.txt\`
- Must list EVERY page with descriptive entry including verifiable facts
- Update when pages are added or removed

---

## 7. New Page Checklist

\`\`\`
[ ] H1 includes brand name
[ ] Brand name appears 3+ times in visible prose
[ ] First paragraph has: brand + industry + location
[ ] At least 5 verifiable facts
[ ] Appropriate JSON-LD schema
[ ] Descriptive alt text on all images
[ ] Page added to navigation
[ ] Page added to llms.txt
[ ] Word count 300–800
[ ] Fact density ratio < 100
[ ] Build passes with no errors
\`\`\`

---

## 8. Editing Rules

- Never remove verifiable facts without replacing them
- Never change H1 to remove brand context
- Never delete existing JSON-LD schema blocks
- Never change prices without owner approval
- After editing, re-check fact density ratio

---

## 9. Common Mistakes

| Mistake | Fix |
|---|---|
| Verbose legal pages (1000+ words, <5 facts) | Keep to 300-500 words |
| H1 without brand name | Always "${brand} — Page Title" |
| Page with <300 words | Add brand context paragraph |
| FAQ in HTML but not schema | Always pair with FAQPage JSON-LD |
| Generic H2s | Include product/page name |

---

## 10. Citation Readiness (target: ≥7/10)

### Structured content for AI extraction:
- Product specs as **bulleted lists** (material, dimensions, turnaround, pricing)
- FAQ sections with clear **question-answer pairs** (visible HTML + JSON-LD)
- Customer testimonials as \`<blockquote>\` with \`<cite>\` attribution — max 1 sentence
- Comparison tables with factual data

### Review/Rating schema:
- Add \`AggregateRating\` to Product schema on pages with testimonials
- Add \`review\` array with \`Review\` objects matching visible testimonials
- Each review: \`author\` (Person with name), \`reviewRating\` (Rating with value), \`reviewBody\`

---

## 11. Trust Signals

- Privacy Policy and Terms of Service pages must exist and link from footer
- Both must have brand name in H1
- Contact page must display: email, phone, hours, location
- Opening hours must be in both visible HTML and Organization schema

---

## 12. GEO Audit Workflow

When running GEO audits via InnotekSEO:

1. **Before changes:** Run \`/audit\` to get baseline scores and analysisId
2. **Review plan:** Check the generated remediation-instructions.md
3. **Execute:** Run \`/act\` to apply approved changes
4. **Verify:** The tool auto-runs \`npm run build\` after changes
5. **Re-audit:** After deployment, run \`/audit\` again to verify improvement
6. **Fix weakest page first** — it's always the gatekeeper for site-wide grade

---

## 13. Competitor Analysis Integration

When InnotekSEO competitor research identifies gaps:
- Run \`/competitor\` to get analysis + counter-content strategy
- Review the remediation-instructions.md generated
- Run \`/act\` to execute approved changes
- Each new page must follow the full checklist in section 7
- Use facts from \`.innotekseo/facts.json\` — never invent new data
- Update navigation and llms.txt in the same session
`;
}


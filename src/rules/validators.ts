import { TITLE_WARN_LENGTH } from "./constants.js";

/**
 * Validate content after an edit or write operation.
 * These are safety-net checks that catch common LLM output errors
 * regardless of what project skill files say.
 *
 * @param filePath Optional file path — skips validation for non-code files (.md, .json, .txt, .yml)
 */
export function validateWrittenContent(content: string, filePath?: string): string[] {
  // Skip validation for non-code files (markdown, JSON, text, YAML, config)
  if (filePath) {
    const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
    if (["md", "json", "txt", "yml", "yaml", "csv", "log"].includes(ext)) {
      return [];
    }
  }

  const warnings: string[] = [];

  // Validate JSON-LD blocks (only static ones — skip Astro dynamic `set:html={...}` expressions)
  const jsonLdRegex = /<script\s+type\s*=\s*["']application\/ld\+json["']\s*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = jsonLdRegex.exec(content)) !== null) {
    const jsonStr = match[1]!.trim();
    // Skip dynamic JSON-LD (Astro expressions like set:html={JSON.stringify(...)})
    if (!jsonStr || jsonStr.startsWith("{") === false) continue;
    try {
      JSON.parse(jsonStr);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lineNum = content.slice(0, match.index).split("\n").length;
      warnings.push(`  Line ~${lineNum}: Invalid JSON-LD — ${msg}`);
    }
  }

  // Check for CSS backslash corruption
  const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let styleMatch: RegExpExecArray | null;
  while ((styleMatch = styleRegex.exec(content)) !== null) {
    const cssBlock = styleMatch[1]!;
    const cssStart = content.slice(0, styleMatch.index).split("\n").length;
    const cssLines = cssBlock.split("\n");
    for (let i = 0; i < cssLines.length; i++) {
      if (/;\s*\\$/.test(cssLines[i]!)) {
        warnings.push(`  Line ~${cssStart + i}: CSS has trailing backslash — remove the \\`);
      }
    }
  }

  // Check for JS label syntax in Astro frontmatter
  // Only flag bare `title: "..."` or `description: "..."` at the TOP level of frontmatter
  // (not inside arrays, objects, or after assignment operators)
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);
  if (frontmatterMatch) {
    const fmLines = frontmatterMatch[1]!.split("\n");
    let braceDepth = 0;
    let bracketDepth = 0;
    for (let i = 0; i < fmLines.length; i++) {
      const line = fmLines[i]!;
      const trimmed = line.trim();
      // Track nesting depth (rough — handles common cases)
      for (const ch of trimmed) {
        if (ch === "{") braceDepth++;
        if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
        if (ch === "[") bracketDepth++;
        if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
      }
      // Only flag at top level (not inside arrays or objects)
      if (braceDepth === 0 && bracketDepth === 0) {
        if (/^(title|description)\s*:\s*["'`]/.test(trimmed) && !trimmed.startsWith("const ") && !trimmed.startsWith("export ")) {
          warnings.push(`  Frontmatter line ${i + 2}: "${trimmed.slice(0, 40)}..." looks like a JS label (no-op). Use \`const ${trimmed.split(":")[0]!.trim()} = ...\` instead.`);
        }
      }
    }
  }

  // Check for double frontmatter fences (--- followed by --- without content between)
  const fenceMatches = content.match(/^---$/gm);
  if (fenceMatches && fenceMatches.length > 2) {
    // More than 2 --- lines means multiple frontmatter blocks
    const lines = content.split("\n");
    for (let i = 0; i < lines.length - 1; i++) {
      if (lines[i]!.trim() === "---" && lines[i + 1]!.trim() === "---") {
        warnings.push(`  Line ${i + 1}: Double frontmatter fence (--- followed by ---). Astro files must have exactly ONE frontmatter block. Merge them.`);
      }
    }
  }

  // Line-by-line checks
  const lines = content.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;

    // Escaped apostrophes
    if (line.includes("\\'")) {
      warnings.push(`  Line ${i + 1}: Contains \\' (escaped apostrophe) — use literal ' instead.`);
    }

    // Trailing backslashes
    if (/[;,)}\]]\s*\\$/.test(line) || /:\s*[^;]+;\s*\\$/.test(line)) {
      warnings.push(`  Line ${i + 1}: Trailing backslash — JS/CSS/HTML have no line continuation.`);
    }

    // Duplicate JSON keys
    if (/("[^"]+"\s*:\s*){2,}/.test(line)) {
      warnings.push(`  Line ${i + 1}: Possible duplicate JSON key.`);
    }

    // Placeholder values
    if (/\[YOUR_[A-Z_]+\]|\[PLACEHOLDER\]|\[TODO\]|\[INSERT\s/i.test(line)) {
      warnings.push(`  Line ${i + 1}: Contains placeholder text — replace with real values.`);
    }

    // Common fabricated/placeholder data patterns
    if (/["']123\s+Business\s/i.test(line) || /["']\+44\s*\(0\)\s*20\s*1234\s*5678/i.test(line) || /["']\+442012345678/i.test(line)) {
      warnings.push(`  INFO: Line ${i + 1}: Contains what looks like placeholder contact data — verify this is real before deploying.`);
    }

    // Founder's name placeholder
    if (/\[Founder['']?s?\s*Name\]/i.test(line)) {
      warnings.push(`  Line ${i + 1}: Contains [Founder's Name] placeholder — replace with actual name.`);
    }
  }

  // Heading hierarchy check — no skipping levels
  const headingPattern = /<h([1-6])\b/gi;
  let prevLevel = 0;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headingPattern.exec(content)) !== null) {
    const level = parseInt(hMatch[1]!, 10);
    if (prevLevel > 0 && level > prevLevel + 1) {
      const lineNum = content.slice(0, hMatch.index).split("\n").length;
      warnings.push(`  INFO: Line ${lineNum}: Heading H${level} follows H${prevLevel} — skipped H${prevLevel + 1}. Fix heading hierarchy.`);
    }
    prevLevel = level;
  }

  // JS comments inside static JSON-LD (skip dynamic Astro set:html expressions)
  const jsonLdRegex2 = /<script\s+type\s*=\s*["']application\/ld\+json["']\s*>([\s\S]*?)<\/script>/gi;
  let jm: RegExpExecArray | null;
  while ((jm = jsonLdRegex2.exec(content)) !== null) {
    const block = jm[1]!.trim();
    if (!block || !block.startsWith("{")) continue; // Skip dynamic expressions
    if (/^\s*\/\//.test(block) || /[^:"]\/\/\s/.test(block)) {
      const lineNum = content.slice(0, jm.index).split("\n").length;
      warnings.push(`  Line ~${lineNum}: JSON-LD contains JS-style comments — invalid in JSON.`);
    }
  }

  // Frontmatter-specific checks
  if (frontmatterMatch) {
    const fm = frontmatterMatch[1]!;
    const fmLines = fm.split("\n");

    // Duplicate const declarations
    const constDecls = new Map<string, number>();
    for (let i = 0; i < fmLines.length; i++) {
      const m = fmLines[i]!.match(/^(?:export\s+)?const\s+(\w+)\s*=/);
      if (m) {
        const name = m[1]!;
        const prev = constDecls.get(name);
        if (prev !== undefined) {
          warnings.push(`  Frontmatter: const ${name} declared twice (lines ${prev + 2} and ${i + 2}) — build will fail.`);
        }
        constDecls.set(name, i);
      }
    }

    // Title length
    for (const line of fmLines) {
      const titleMatch = line.match(/const\s+title\s*=\s*["'`](.+?)["'`]/);
      if (titleMatch && titleMatch[1]!.length > TITLE_WARN_LENGTH) {
        warnings.push(`  Title is ${titleMatch[1]!.length} chars — should be under 60 for SEO.`);
      }
    }

    // JS statements outside frontmatter (skip script/style blocks)
    const fmEnd = content.indexOf("---", 3);
    const afterFrontmatter = fmEnd >= 0 ? content.slice(fmEnd + 3) : "";
    // Remove script and style blocks before checking for stray JS
    const templateOnly = afterFrontmatter
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "");
    const afterLines = templateOnly.split("\n");
    for (let i = 0; i < afterLines.length; i++) {
      const trimmed = afterLines[i]!.trim();
      if (/^(const|let|var|import)\s/.test(trimmed) && !trimmed.startsWith("<!--")) {
        const absLine = (fmLines.length + 2) + i;
        warnings.push(`  Line ~${absLine}: JS statement "${trimmed.slice(0, 40)}..." found OUTSIDE frontmatter — build will fail.`);
      }
    }

    // Const declared but not used in template (INFO)
    // Use templateOnly (script/style stripped) to avoid false positives from JS inside <script> blocks
    const titleDeclared = fm.includes("const title") || /const\s*\{[^}]*\btitle\b/.test(fm) || /title\s*[?:]/.test(fm);
    const descDeclared = fm.includes("const description") || /const\s*\{[^}]*\bdescription\b/.test(fm) || /description\s*[?:]/.test(fm);
    if (titleDeclared && !templateOnly.includes("{title}") && templateOnly.includes('title="')) {
      warnings.push(`  INFO: const title declared but template still uses inline title="...". Update to title={title}.`);
    }
    if (descDeclared && !templateOnly.includes("{description}") && templateOnly.includes('description="')) {
      warnings.push(`  INFO: const description declared but template still uses inline description="...". Update to description={description}.`);
    }

    // Template uses variable but const missing (ERROR)
    // Check for both direct declarations (const title = ...) and destructured (const { title } = ...)
    // Also check Props interface (Astro component props)
    const hasTitleDecl = fm.includes("const title") || /const\s*\{[^}]*\btitle\b/.test(fm) || /title\s*[?:]/.test(fm);
    const hasDescDecl = fm.includes("const description") || /const\s*\{[^}]*\bdescription\b/.test(fm) || /description\s*[?:]/.test(fm);
    // Strip script/style blocks from template before checking for variable usage
    const cleanTemplate = templateOnly;
    if (!hasTitleDecl && cleanTemplate.includes("{title}")) {
      warnings.push(`  Template uses {title} but const title is NOT declared — build will fail.`);
    }
    if (!hasDescDecl && cleanTemplate.includes("{description}")) {
      warnings.push(`  Template uses {description} but const description is NOT declared — build will fail.`);
    }
  }

  return warnings;
}

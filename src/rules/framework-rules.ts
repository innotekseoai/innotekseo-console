/**
 * Framework-specific structural rules for the agent.
 * These are generic per-framework syntax rules, not project-specific content rules.
 */
export const FRAMEWORK_RULES: Record<string, string> = {
  astro: `
ASTRO FRONTMATTER:
- Astro frontmatter is between --- fences and is real JavaScript/TypeScript — NOT YAML.
- To declare variables: \`const title = "Page Title";\`
- WRONG: \`title: "Page Title"\` — this is a JavaScript label statement (no-op), NOT a variable declaration. NEVER use this syntax.
- If you extract title/description into const variables, you MUST also update the layout component call:
  BEFORE: <PageLayout title="Hard-coded Title" description="Hard-coded desc">
  AFTER:  <PageLayout title={title} description={description}>
- Imports go at the top of the frontmatter block, before const declarations.
- Template expressions use {variable} not \${variable}.
- const/let/var/import statements go ONLY between --- fences. NEVER in the HTML template section.`,
  nextjs: `
NEXT.JS METADATA:
- App Router: export metadata object or generateMetadata function from page.tsx
- Pages Router: use next/head in the component
- JSON-LD: use <script type="application/ld+json"> in the component body`,
  wordpress: `
WORDPRESS:
- SEO fields are managed by the detected SEO plugin (Yoast, RankMath, AIOSEO)
- Use the appropriate meta fields for the active plugin
- New posts should always be created as drafts`,
  html: `
STATIC HTML:
- Edit <title> and <meta name="description"> directly in <head>
- JSON-LD goes in <script type="application/ld+json"> in <head> or end of <body>`,
};

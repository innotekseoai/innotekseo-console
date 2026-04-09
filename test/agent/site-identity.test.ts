import { describe, it, expect } from "vitest";
import { buildSiteIdentity, formatSiteIdentityContext } from "../../src/agent/site-identity.js";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

describe("SiteIdentity", () => {
  it("builds identity from a project with pages", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "site-identity-"));
    const pagesDir = path.join(tmpDir, "src", "pages");
    fs.mkdirSync(pagesDir, { recursive: true });

    // Create a minimal homepage
    fs.writeFileSync(path.join(pagesDir, "index.astro"), `---
import PageLayout from '@/layouts/PageLayout.astro';
const title = "My Brand — Home";
---
<PageLayout title={title}>
  <h1>Welcome to My Brand</h1>
  <p>We deliver trusted solutions for your business needs.</p>
</PageLayout>
`);

    const identity = buildSiteIdentity(tmpDir, "My Brand");
    expect(identity.brandName).toBe("My Brand");
    expect(identity.brandVoice).toContain("My Brand");
    expect(identity.pageStructure).toContain("PageLayout");
    expect(identity.existingTopics.length).toBeGreaterThan(0);

    fs.rmSync(tmpDir, { recursive: true });
  });

  it("handles empty project gracefully", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "site-identity-empty-"));
    const identity = buildSiteIdentity(tmpDir, "TestBrand");
    expect(identity.brandName).toBe("TestBrand");
    // Empty project gets default voice — brand name is in the identity, not necessarily in voice
    expect(identity.brandVoice).toBeTruthy();
    fs.rmSync(tmpDir, { recursive: true });
  });

  it("formats identity as context text", () => {
    const identity = {
      brandName: "TestCo",
      brandVoice: "Professional, UK-focused",
      pageStructure: "Uses PageLayout with title/description props",
      existingTopics: ["Cloud Services", "About Us"],
      factsSummary: "- location: London, UK",
    };
    const formatted = formatSiteIdentityContext(identity);
    expect(formatted).toContain("## Site Identity");
    expect(formatted).toContain("TestCo");
    expect(formatted).toContain("Professional");
    expect(formatted).toContain("Cloud Services");
    expect(formatted).toContain("London, UK");
  });
});

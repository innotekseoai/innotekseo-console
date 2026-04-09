import { describe, it, expect } from "vitest";
import { determineOnboardingPath } from "../../../src/terminal/onboarding/wizard.js";

describe("Onboarding wizard", () => {
  it("returns 'full' when no global config exists", () => {
    const path = determineOnboardingPath(false, false, false);
    expect(path).toBe("full");
  });

  it("returns 'rekey' when global exists but no API key", () => {
    const path = determineOnboardingPath(true, false, false);
    expect(path).toBe("rekey");
  });

  it("returns 'project' when global + key exist but no project config", () => {
    const path = determineOnboardingPath(true, true, false);
    expect(path).toBe("project");
  });

  it("returns 'skip' when everything is configured", () => {
    const path = determineOnboardingPath(true, true, true);
    expect(path).toBe("skip");
  });
});

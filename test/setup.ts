import { vi } from "vitest";

// Mock keytar globally — libsecret native binary is not available in CI/test environments.
// Individual test files (e.g. keychain.test.ts) apply their own vi.mock("keytar") which
// takes precedence; this fallback prevents the native module from crashing collection of
// other test files that transitively import Keychain via the barrel src/index.ts.
vi.mock("keytar", () => ({
  default: {
    getPassword: vi.fn().mockResolvedValue(null),
    setPassword: vi.fn().mockResolvedValue(undefined),
    deletePassword: vi.fn().mockResolvedValue(false),
    findCredentials: vi.fn().mockResolvedValue([]),
  },
}));

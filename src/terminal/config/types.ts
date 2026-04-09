export interface StartupConfig {
  autoScan?: boolean;
  autoExtractFacts?: boolean;
}

export interface GlobalConfig {
  provider: "gemini" | "anthropic" | "openai";
  model: string;
  agentMode: "supervised" | "autopilot";
  theme: "dark" | "light";
  completedOnboarding: boolean;
  startup?: StartupConfig;
}

export interface ProjectConfig {
  projectName: string;
  brandName: string;
  framework: string;
  liveUrl: string;
  agentMode: "supervised" | "autopilot" | "";
  model: string;
}

export const DEFAULT_GLOBAL_CONFIG: GlobalConfig = {
  provider: "gemini",
  model: "gemini-2.5-flash",
  agentMode: "supervised",
  theme: "dark",
  completedOnboarding: false,
};

export const DEFAULT_PROJECT_CONFIG: ProjectConfig = {
  projectName: "",
  brandName: "",
  framework: "",
  liveUrl: "",
  agentMode: "",
  model: "",
};

export const PROVIDER_DEFAULTS: Record<string, string> = {
  gemini: "gemini-2.5-flash",
  anthropic: "claude-sonnet-4-20250514",
  openai: "gpt-4o",
};

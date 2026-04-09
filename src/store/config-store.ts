import { eq } from "drizzle-orm";
import { projects, llmConfigs } from "./schema.js";
import type { GlobalDb } from "./db.js";

interface RegisterProjectInput {
  name: string;
  directory: string;
  framework: string;
  liveUrl?: string;
  wordpressMode?: string;
}

interface UpdateProjectInput {
  name?: string;
  liveUrl?: string;
  framework?: string;
  wordpressMode?: string;
}

interface LlmConfigInput {
  provider: string;
  model: string;
  isDefault: boolean;
}

export class ConfigStore {
  constructor(private db: GlobalDb) {}

  registerProject(input: RegisterProjectInput) {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.db.insert(projects).values({
      id,
      name: input.name,
      directory: input.directory,
      framework: input.framework,
      liveUrl: input.liveUrl ?? null,
      wordpressMode: input.wordpressMode ?? null,
      createdAt: now,
      updatedAt: now,
    }).run();
    return this.getProject(id)!;
  }

  getProject(id: string) {
    const rows = this.db.select().from(projects).where(eq(projects.id, id)).all();
    return rows[0] ?? null;
  }

  listProjects() {
    return this.db.select().from(projects).all();
  }

  updateProject(id: string, input: UpdateProjectInput) {
    const existing = this.getProject(id);
    if (!existing) throw new Error(`Project not found: ${id}`);
    this.db.update(projects)
      .set({
        name: input.name ?? existing.name,
        liveUrl: input.liveUrl ?? existing.liveUrl,
        framework: input.framework ?? existing.framework,
        wordpressMode: input.wordpressMode ?? existing.wordpressMode,
        updatedAt: Date.now(),
      })
      .where(eq(projects.id, id))
      .run();
  }

  findByDirectory(directory: string) {
    const rows = this.db.select().from(projects).where(eq(projects.directory, directory)).all();
    return rows[0] ?? null;
  }

  setLlmConfig(input: LlmConfigInput) {
    const id = crypto.randomUUID();
    if (input.isDefault) {
      this.db.update(llmConfigs).set({ isDefault: 0 }).where(eq(llmConfigs.isDefault, 1)).run();
    }
    this.db.insert(llmConfigs).values({
      id,
      provider: input.provider,
      model: input.model,
      isDefault: input.isDefault ? 1 : 0,
    }).run();
  }

  getDefaultLlmConfig() {
    const rows = this.db.select().from(llmConfigs).where(eq(llmConfigs.isDefault, 1)).all();
    return rows[0] ?? null;
  }

  getLlmConfigs() {
    return this.db.select().from(llmConfigs).all();
  }
}

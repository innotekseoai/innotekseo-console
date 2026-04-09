import { eq, desc } from "drizzle-orm";
import { conversations, messages, auditResults, contentInventory } from "./schema.js";
import type { ProjectDb } from "./db.js";

interface AddMessageInput {
  role: string;
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  toolResult?: unknown;
}

interface SaveAuditInput {
  url: string;
  geoScore: number | null;
  resultJson: string;
}

export class HistoryStore {
  constructor(private db: ProjectDb) {}

  createConversation(title: string) {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.db.insert(conversations).values({ id, title, createdAt: now, updatedAt: now }).run();
    return { id, title, createdAt: now, updatedAt: now };
  }

  listConversations() {
    return this.db.select().from(conversations).orderBy(desc(conversations.updatedAt)).all();
  }

  addMessage(conversationId: string, input: AddMessageInput) {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.db.insert(messages).values({
      id,
      conversationId,
      role: input.role,
      content: input.content,
      toolCallId: input.toolCallId ?? null,
      toolName: input.toolName ?? null,
      toolArgs: input.toolArgs ? JSON.stringify(input.toolArgs) : null,
      toolResult: input.toolResult !== undefined ? JSON.stringify(input.toolResult) : null,
      timestamp: now,
    }).run();
    this.db.update(conversations).set({ updatedAt: now }).where(eq(conversations.id, conversationId)).run();
    return { id, timestamp: now };
  }

  getMessages(conversationId: string) {
    return this.db.select().from(messages).where(eq(messages.conversationId, conversationId)).orderBy(messages.timestamp).all();
  }

  saveAuditResult(input: SaveAuditInput) {
    const id = crypto.randomUUID();
    const now = Date.now();
    this.db.insert(auditResults).values({ id, url: input.url, geoScore: input.geoScore, resultJson: input.resultJson, createdAt: now }).run();
    return { id, createdAt: now };
  }

  getAuditResults(url: string) {
    return this.db.select().from(auditResults).where(eq(auditResults.url, url)).orderBy(desc(auditResults.createdAt)).all();
  }

  getAllAuditResults() {
    return this.db.select().from(auditResults).orderBy(desc(auditResults.createdAt)).all();
  }

  getContentInventory() {
    return this.db.select().from(contentInventory).all();
  }
}

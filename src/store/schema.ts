import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

// ── Global DB tables (console.db) ──

export const projects = sqliteTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  directory: text("directory").notNull(),
  framework: text("framework").notNull(),
  liveUrl: text("live_url"),
  wordpressMode: text("wordpress_mode"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const llmConfigs = sqliteTable("llm_configs", {
  id: text("id").primaryKey(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  isDefault: integer("is_default").notNull().default(0),
});

export const apiKeys = sqliteTable("api_keys", {
  provider: text("provider").primaryKey(),
  encryptedKey: text("encrypted_key").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

// ── Per-project DB tables (project.db) ──

export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(),
  title: text("title"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull().references(() => conversations.id),
  role: text("role").notNull(),
  content: text("content").notNull(),
  toolCallId: text("tool_call_id"),
  toolName: text("tool_name"),
  toolArgs: text("tool_args"),
  toolResult: text("tool_result"),
  timestamp: integer("timestamp").notNull(),
});

export const auditResults = sqliteTable("audit_results", {
  id: text("id").primaryKey(),
  url: text("url").notNull(),
  geoScore: real("geo_score"),
  resultJson: text("result_json").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const contentInventory = sqliteTable("content_inventory", {
  id: text("id").primaryKey(),
  path: text("path").notNull(),
  title: text("title"),
  description: text("description"),
  geoScore: real("geo_score"),
  hasSchema: integer("has_schema").notNull().default(0),
  issuesJson: text("issues_json"),
  updatedAt: integer("updated_at").notNull(),
});

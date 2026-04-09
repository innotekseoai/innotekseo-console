import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import fs from "node:fs";
import * as globalSchema from "./schema.js";

export type GlobalDb = BetterSQLite3Database<typeof globalSchema>;
export type ProjectDb = BetterSQLite3Database<typeof globalSchema>;

export function createGlobalDb(dir: string): GlobalDb {
  fs.mkdirSync(dir, { recursive: true });
  const dbPath = path.join(dir, "console.db");
  const sqlite = new Database(dbPath);

  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      directory TEXT NOT NULL,
      framework TEXT NOT NULL,
      live_url TEXT,
      wordpress_mode TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS llm_configs (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      provider TEXT PRIMARY KEY,
      encrypted_key TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  return drizzle(sqlite, { schema: globalSchema });
}

export function createProjectDb(dir: string): ProjectDb {
  fs.mkdirSync(dir, { recursive: true });
  const dbPath = path.join(dir, "project.db");
  const sqlite = new Database(dbPath);

  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      title TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL REFERENCES conversations(id),
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      tool_call_id TEXT,
      tool_name TEXT,
      tool_args TEXT,
      tool_result TEXT,
      timestamp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_results (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      geo_score REAL,
      result_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS content_inventory (
      id TEXT PRIMARY KEY,
      path TEXT NOT NULL,
      title TEXT,
      description TEXT,
      geo_score REAL,
      has_schema INTEGER NOT NULL DEFAULT 0,
      issues_json TEXT,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_snapshots (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      overall_score REAL,
      entity_clarity REAL,
      fact_density REAL,
      schema_score REAL,
      aeo_score REAL,
      findings TEXT,
      timestamp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS issue_patterns (
      id TEXT PRIMARY KEY,
      issue_type TEXT NOT NULL,
      page_pattern TEXT,
      occurrence_count INTEGER DEFAULT 1,
      fix_strategy TEXT,
      success_rate REAL,
      last_seen INTEGER
    );

    CREATE TABLE IF NOT EXISTS tool_outcomes (
      id TEXT PRIMARY KEY,
      tool_name TEXT NOT NULL,
      task_type TEXT,
      success INTEGER NOT NULL,
      duration_ms INTEGER,
      error_message TEXT,
      timestamp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learned_preferences (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      preference TEXT NOT NULL,
      reason TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS skill_notes (
      id TEXT PRIMARY KEY,
      skill_file TEXT NOT NULL,
      original_rule TEXT,
      adapted_rule TEXT NOT NULL,
      reason TEXT,
      effectiveness REAL,
      created_at INTEGER NOT NULL
    );
  `);

  return drizzle(sqlite, { schema: globalSchema });
}

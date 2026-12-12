import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import type { DbClient } from './db';

export function createNodeSqliteDb(dbPathInput?: string): { db: DbClient; raw: Database.Database } {
  const dbPath = path.resolve(process.cwd(), dbPathInput || process.env.DATABASE_PATH || './data/officeverse.db');
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const hasTenants = sqlite
    .prepare(`SELECT name FROM sqlite_master WHERE type='table' AND name='tenants'`)
    .get();

  const migrationsDir = path.resolve(process.cwd(), 'migrations');

  if (!hasTenants) {
    // Fresh database: apply all numbered migrations in order (0001 -> 0002 -> 0003 -> ...)
    if (fs.existsSync(migrationsDir)) {
      const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
      for (const file of files) {
        sqlite.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
        sqlite.prepare(`INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)`).run(file);
      }
    }
  } else {
    // Existing database: mark base 0001 & 0002 applied and run pending 0003+ migrations safely
    sqlite.prepare(`INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)`).run('0001_initial_schema.sql');
    sqlite.prepare(`INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)`).run('0002_seed_data.sql');

    const appliedRows = sqlite.prepare(`SELECT filename FROM schema_migrations`).all() as Array<{ filename: string }>;
    const applied = new Set(appliedRows.map((r) => r.filename));

    if (fs.existsSync(migrationsDir)) {
      const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
      for (const file of files) {
        if (applied.has(file)) continue;
        if (file === '0003_lobby_and_welcome_space.sql') {
          const tenantCols = sqlite.prepare(`PRAGMA table_info(tenants)`).all() as Array<{ name: string }>;
          if (tenantCols.some((c) => c.name === 'is_demo')) {
            // Columns already present from earlier schema; ensure demo flags & welcome seed rows exist idempotently
            sqlite.exec(`
              UPDATE tenants SET is_demo = 1 WHERE id IN ('ten_noor_tech', 'ten_atlas_labs');
              UPDATE rooms
              SET name_ar = 'البهو الرئيسي | Main Lobby',
                  name_en = 'البهو الرئيسي | Main Lobby',
                  room_type = 'reception'
              WHERE id IN ('rm_noor_lobby', 'rm_atlas_hub');
            `);
            sqlite.prepare(`INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)`).run(file);
            continue;
          }
        }
        if (file === '0004_avatar_identity.sql') {
          const userCols = sqlite.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
          if (userCols.some((c) => c.name === 'avatar_config_json')) {
            sqlite.prepare(`INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)`).run(file);
            continue;
          }
        }
        sqlite.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
        sqlite.prepare(`INSERT OR IGNORE INTO schema_migrations (filename) VALUES (?)`).run(file);
      }
    }
  }

  const db: DbClient = {
    async first<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const row = sqlite.prepare(sql).get(...params);
      return (row as T) ?? null;
    },
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const rows = sqlite.prepare(sql).all(...params);
      return rows as T[];
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const info = sqlite.prepare(sql).run(...params);
      return { changes: info.changes };
    },
  };

  return { db, raw: sqlite };
}

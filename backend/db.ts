import type { D1Database } from '@cloudflare/workers-types';

export interface DbClient {
  first<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<{ changes: number }>;
}

export function createD1Adapter(d1: D1Database): DbClient {
  return {
    async first<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
      const stmt = d1.prepare(sql);
      const bound = params.length > 0 ? stmt.bind(...params) : stmt;
      const result = await bound.first<T>();
      return result ?? null;
    },
    async all<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const stmt = d1.prepare(sql);
      const bound = params.length > 0 ? stmt.bind(...params) : stmt;
      const result = await bound.all<T>();
      return (result.results as T[]) ?? [];
    },
    async run(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const stmt = d1.prepare(sql);
      const bound = params.length > 0 ? stmt.bind(...params) : stmt;
      const result = await bound.run();
      return { changes: result.meta?.changes ?? 0 };
    },
  };
}

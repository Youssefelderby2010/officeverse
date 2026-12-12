import type { DbClient } from './db';
import { sha256Hex, verifySessionSignature } from './security';

export type UserRole = 'platform_owner' | 'company_admin' | 'manager' | 'employee' | 'guest';

export interface AuthContext {
  userId: string;
  tenantId: string;
  email: string;
  fullName: string;
  role: UserRole;
  departmentId: string | null;
  tenantName: string;
  tenantStatus: string;
  tenantPlan: string;
  sessionId: string;
}

export interface AppContext {
  db: DbClient;
  geminiApiKey?: string;
  sessionSecret: string;
  clientIp: string;
  userAgent: string;
}

export function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(extraHeaders ?? {}),
    },
  });
}

export function errorJson(message: string, status = 400): Response {
  return json({ error: message }, status);
}

export async function parseBody<T = Record<string, unknown>>(request: Request, maxBytes = 3_000_000): Promise<T> {
  const text = await request.text();
  if (text.length > maxBytes) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

function extractToken(request: Request): string | null {
  const authHeader = request.headers.get('Authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = request.headers.get('Cookie');
  if (cookieHeader) {
    const cookies = cookieHeader.split(';');
    for (const part of cookies) {
      const [k, ...v] = part.trim().split('=');
      if (k === 'ov_session') {
        return decodeURIComponent(v.join('='));
      }
    }
  }
  return null;
}

export async function authenticateRequest(request: Request, ctx: AppContext): Promise<AuthContext | null> {
  const token = extractToken(request);
  if (!token) return null;

  const sessionId = await verifySessionSignature(token, ctx.sessionSecret);
  if (!sessionId) return null;

  const tokenHash = await sha256Hex(token);
  const row = await ctx.db.first<{
    session_id: string;
    user_id: string;
    tenant_id: string;
    expires_at: string;
    email: string;
    full_name: string;
    role: UserRole;
    department_id: string | null;
    is_active: number;
    tenant_name: string;
    tenant_status: string;
    tenant_plan: string;
  }>(
    `SELECT s.id AS session_id, s.user_id, s.tenant_id, s.expires_at,
            u.email, u.full_name, u.role, u.department_id, u.is_active,
            t.name AS tenant_name, t.status AS tenant_status, t.plan AS tenant_plan
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id AND u.tenant_id = s.tenant_id
     INNER JOIN tenants t ON t.id = s.tenant_id
     WHERE s.id = ? AND s.token_hash = ?`,
    [sessionId, tokenHash]
  );

  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    await ctx.db.run(`DELETE FROM sessions WHERE id = ?`, [row.session_id]);
    return null;
  }
  if (!row.is_active || row.tenant_status === 'suspended') {
    return null;
  }

  return {
    userId: row.user_id,
    tenantId: row.tenant_id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    departmentId: row.department_id,
    tenantName: row.tenant_name,
    tenantStatus: row.tenant_status,
    tenantPlan: row.tenant_plan,
    sessionId: row.session_id,
  };
}

export function hasRole(auth: AuthContext, allowed: UserRole[]): boolean {
  return allowed.includes(auth.role);
}

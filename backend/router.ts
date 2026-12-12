import { errorJson, json, type AppContext } from './context';
import { handleAdminAndAiRoutes } from './routes/admin-ai';
import { handleAuthRoutes } from './routes/auth';
import { handleHqAndRoomsRoutes } from './routes/hq-rooms';
import { handleWorkRoutes } from './routes/work';

export async function handleApiRequest(request: Request, ctx: AppContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === '/api/health' && request.method === 'GET') {
    return json({ ok: true, service: 'officeverse-api' });
  }

  try {
    const authRes = await handleAuthRoutes(request, path, ctx);
    if (authRes) return authRes;

    const hqRes = await handleHqAndRoomsRoutes(request, path, ctx);
    if (hqRes) return hqRes;

    const workRes = await handleWorkRoutes(request, path, ctx);
    if (workRes) return workRes;

    const adminRes = await handleAdminAndAiRoutes(request, path, ctx);
    if (adminRes) return adminRes;

    return errorJson('API endpoint not found.', 404);
  } catch (err) {
    console.error('API Error:', err);
    const detail = err instanceof Error ? err.message : String(err);
    if (/no such table|no such column|CHECK constraint failed|D1_/i.test(detail)) {
      return errorJson(`Database error: ${detail}`, 500);
    }
    return errorJson('Internal server error.', 500);
  }
}

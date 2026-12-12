import type { D1Database, PagesFunction, Response as CfResponse } from '@cloudflare/workers-types';
import { isGeminiConfigured } from '../../backend/ai';
import { createD1Adapter } from '../../backend/db';
import { handleApiRequest } from '../../backend/router';

interface SecretsStoreBinding {
  get(): Promise<string>;
}

interface Env {
  DB?: D1Database;
  GEMINI_API_KEY?: string | SecretsStoreBinding;
  SESSION_SECRET?: string | SecretsStoreBinding;
}

type SecretStatus = 'missing' | 'empty' | 'placeholder' | 'too_short' | 'configured';

async function resolveEnvSecret(value: string | SecretsStoreBinding | undefined): Promise<{
  present: boolean;
  value: string;
}> {
  if (typeof value === 'string') {
    return { present: true, value: value.trim() };
  }
  if (value && typeof value === 'object' && typeof value.get === 'function') {
    try {
      const resolved = await value.get();
      return { present: true, value: typeof resolved === 'string' ? resolved.trim() : '' };
    } catch {
      return { present: false, value: '' };
    }
  }
  return { present: false, value: '' };
}

function classifySessionSecret(resolved: { present: boolean; value: string }): SecretStatus {
  if (!resolved.present) return 'missing';
  if (!resolved.value) return 'empty';
  if (resolved.value === 'REPLACE_WITH_RANDOM_32_BYTE_SECRET') return 'placeholder';
  if (resolved.value.length < 16) return 'too_short';
  return 'configured';
}

function jsonError(payload: Record<string, unknown>, status = 500): CfResponse {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  }) as unknown as CfResponse;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const dbBound = Boolean(env?.DB);

  const [sessionSecretResolved, geminiResolved] = await Promise.all([
    resolveEnvSecret(env?.SESSION_SECRET),
    resolveEnvSecret(env?.GEMINI_API_KEY),
  ]);
  const sessionSecretStatus = classifySessionSecret(sessionSecretResolved);
  const aiConfigured = isGeminiConfigured(geminiResolved.value);

  if (url.pathname === '/api/health' && request.method === 'GET') {
    const healthy = dbBound && sessionSecretStatus === 'configured';
    return jsonError(
      {
        ok: healthy,
        service: 'officeverse-api',
        checks: {
          dbBound,
          sessionSecretStatus,
          aiConfigured,
        },
      },
      healthy ? 200 : 503
    );
  }

  if (!dbBound || !env?.DB) {
    return jsonError({
      error:
        'D1 database binding "DB" is not configured in Cloudflare Pages for this environment. Bind "DB" to "officeverse-db" in wrangler.toml / Pages Settings and trigger a new deployment.',
      code: 'D1_BINDING_MISSING',
      diagnostics: {
        dbBound: false,
        sessionSecretStatus,
        requestHost: url.hostname,
      },
    });
  }

  if (sessionSecretStatus !== 'configured') {
    const isHashDeploymentUrl = /^[a-f0-9]{8}\./i.test(url.hostname);
    return jsonError({
      error:
        sessionSecretStatus === 'missing' || sessionSecretStatus === 'empty'
          ? 'SESSION_SECRET is not configured in Cloudflare Pages for this deployment environment. Add SESSION_SECRET under Settings -> Variables and Secrets for BOTH Production and Preview, then trigger a new deployment and test the new deployment URL.'
          : 'SESSION_SECRET in Cloudflare Pages is invalid (placeholder or shorter than 16 characters). Replace it with a strong random 32+ character secret and redeploy.',
      code:
        sessionSecretStatus === 'missing' || sessionSecretStatus === 'empty'
          ? 'SESSION_SECRET_MISSING'
          : 'SESSION_SECRET_INVALID',
      diagnostics: {
        dbBound: true,
        sessionSecretStatus,
        requestHost: url.hostname,
        isDeploymentHashSubdomain: isHashDeploymentUrl,
      },
    });
  }

  const db = createD1Adapter(env.DB);
  const clientIp = request.headers.get('CF-Connecting-IP') || '0.0.0.0';
  const userAgent = request.headers.get('User-Agent') || '';

  const res = await handleApiRequest(request as unknown as globalThis.Request, {
    db,
    geminiApiKey: geminiResolved.value || undefined,
    sessionSecret: sessionSecretResolved.value,
    clientIp,
    userAgent,
  });

  return res as unknown as CfResponse;
};

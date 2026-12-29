export interface Env {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SESSION_SECRET?: string;
}

export interface PagesContext<E = Env> {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
}

export const ALLOWED_SYNC_KEYS: ReadonlySet<string> = new Set([
  'hb_store_settings',
  'hb_categories',
  'hb_products',
  'hb_stock_mutations',
  'hb_ingredients',
  'hb_ingredient_mutations',
  'hb_active_shift',
  'hb_shift_history',
  'hb_held_orders',
  'hb_completed_orders',
  'hb_approval_requests',
  'hb_daily_order_counter',
  'hb_archived_daily_summaries',
]);

export function isSupabaseConfigured(env: Env): boolean {
  return Boolean(
    env.SUPABASE_URL &&
      env.SUPABASE_URL.trim().length > 0 &&
      env.SUPABASE_SERVICE_ROLE_KEY &&
      env.SUPABASE_SERVICE_ROLE_KEY.trim().length > 0,
  );
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}

function getBaseUrl(env: Env): string {
  return (env.SUPABASE_URL ?? '').trim().replace(/\/$/, '');
}

function getAuthHeaders(env: Env): Record<string, string> {
  const key = (env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
}

export async function supabaseRest(
  env: Env,
  pathAndQuery: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = `${getBaseUrl(env)}${pathAndQuery}`;
  const baseHeaders = getAuthHeaders(env);
  const incomingHeaders =
    init.headers instanceof Headers
      ? Object.fromEntries(init.headers.entries())
      : Array.isArray(init.headers)
        ? Object.fromEntries(init.headers)
        : (init.headers as Record<string, string> | undefined) ?? {};

  return fetch(url, {
    ...init,
    headers: {
      ...baseHeaders,
      ...incomingHeaders,
    },
  });
}

export async function supabaseRpc<T>(
  env: Env,
  fnName: string,
  args: Record<string, unknown> = {},
): Promise<{ ok: boolean; status: number; data: T | null; errorText?: string }> {
  try {
    const response = await supabaseRest(env, `/rest/v1/rpc/${encodeURIComponent(fnName)}`, {
      method: 'POST',
      body: JSON.stringify(args),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      return { ok: false, status: response.status, data: null, errorText };
    }

    const data = (await response.json()) as T;
    return { ok: true, status: response.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      data: null,
      errorText: err instanceof Error ? err.message : 'Network error',
    };
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function signSessionToken(
  userId: string,
  role: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const payload = {
    sub: userId,
    role,
    iat: Math.floor(Date.now() / 1000),
    jti: crypto.randomUUID(),
  };
  const encodedPayload = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const effectiveSecret = secret.trim() || 'hendhys-pos-default-signing-secret';

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(effectiveSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signatureBuffer = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    encoder.encode(encodedPayload),
  );
  const encodedSignature = bytesToBase64Url(new Uint8Array(signatureBuffer));
  return `hb.${encodedPayload}.${encodedSignature}`;
}

import {
  isSupabaseConfigured,
  jsonResponse,
  supabaseRpc,
  type PagesContext,
} from './_supabase';

interface KeepAliveResult {
  ok?: boolean;
  dbBytes?: number;
  pingCount?: number;
  timestamp?: string;
}

async function handleHealth(context: PagesContext): Promise<Response> {
  if (!isSupabaseConfigured(context.env)) {
    return jsonResponse({
      ok: true,
      cloudConnected: false,
      mode: 'local',
      dbBytes: null,
      timestamp: new Date().toISOString(),
    });
  }

  const rpc = await supabaseRpc<KeepAliveResult>(context.env, 'pos_keepalive_ping', {});

  return jsonResponse({
    ok: true,
    cloudConnected: rpc.ok,
    mode: rpc.ok ? 'postgresql' : 'error',
    dbBytes: rpc.data?.dbBytes ?? null,
    pingCount: rpc.data?.pingCount ?? null,
    timestamp: new Date().toISOString(),
  });
}

export function onRequestGet(context: PagesContext): Promise<Response> {
  return handleHealth(context);
}

export function onRequestPost(context: PagesContext): Promise<Response> {
  return handleHealth(context);
}

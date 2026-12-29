import {
  isSupabaseConfigured,
  jsonResponse,
  supabaseRpc,
  type PagesContext,
} from '../_supabase';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const role = url.searchParams.get('role');

  if (role !== 'cashier' && role !== 'supervisor') {
    return jsonResponse({ ok: false, message: 'Role tidak valid.', users: [] }, 400);
  }

  if (!isSupabaseConfigured(context.env)) {
    return jsonResponse(
      { ok: false, code: 'CLOUD_NOT_CONFIGURED', users: [] },
      503,
    );
  }

  const rpc = await supabaseRpc<unknown[]>(context.env, 'pos_list_users_by_role', {
    p_role: role,
  });

  if (!rpc.ok) {
    return jsonResponse(
      { ok: false, message: 'Gagal memuat daftar pengguna dari PostgreSQL.', users: [] },
      502,
    );
  }

  return jsonResponse({
    ok: true,
    users: Array.isArray(rpc.data) ? rpc.data : [],
  });
}

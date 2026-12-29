import {
  isSupabaseConfigured,
  jsonResponse,
  supabaseRest,
  type PagesContext,
} from '../_supabase';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  if (!isSupabaseConfigured(context.env)) {
    return jsonResponse(
      { ok: false, code: 'CLOUD_NOT_CONFIGURED', collections: [], dailySummaries: [] },
      503,
    );
  }

  const url = new URL(context.request.url);
  const since = (url.searchParams.get('since') ?? '').trim();

  let collectionsQuery =
    '/rest/v1/pos_sync_collections?select=collection_key,payload,version,device_id,updated_at&order=updated_at.asc';
  if (since && !Number.isNaN(Date.parse(since))) {
    collectionsQuery += `&updated_at=gt.${encodeURIComponent(since)}`;
  }

  const summariesQuery =
    '/rest/v1/daily_sales_summaries?select=*&order=summary_date.desc&limit=3650';

  try {
    const [collectionsRes, summariesRes] = await Promise.all([
      supabaseRest(context.env, collectionsQuery, { method: 'GET' }),
      supabaseRest(context.env, summariesQuery, { method: 'GET' }),
    ]);

    if (!collectionsRes.ok) {
      return jsonResponse(
        { ok: false, message: 'Gagal menarik data sinkronisasi dari PostgreSQL.' },
        502,
      );
    }

    const collections = (await collectionsRes.json()) as unknown[];
    const dailySummaries = summariesRes.ok ? ((await summariesRes.json()) as unknown[]) : [];

    return jsonResponse({
      ok: true,
      serverTime: new Date().toISOString(),
      collections: Array.isArray(collections) ? collections : [],
      dailySummaries: Array.isArray(dailySummaries) ? dailySummaries : [],
    });
  } catch {
    return jsonResponse(
      { ok: false, message: 'Koneksi ke PostgreSQL terputus saat menarik data.' },
      502,
    );
  }
}

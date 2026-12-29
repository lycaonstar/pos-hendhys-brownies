import {
  ALLOWED_SYNC_KEYS,
  isSupabaseConfigured,
  jsonResponse,
  supabaseRest,
  type PagesContext,
} from '../_supabase';

interface SyncChangeItem {
  key?: string;
  payload?: unknown;
}

interface DailySummaryRow {
  summary_date?: string;
  paid_orders_count?: number;
  voided_orders_count?: number;
  items_sold_count?: number;
  gross_sales?: number;
  discount_total?: number;
  tax_total?: number;
  net_sales?: number;
  cash_total?: number;
  qris_total?: number;
  edc_total?: number;
}

interface PushBody {
  deviceId?: string;
  updatedBy?: string;
  changes?: SyncChangeItem[];
  dailySummaries?: DailySummaryRow[];
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isSupabaseConfigured(context.env)) {
    return jsonResponse(
      { ok: false, code: 'CLOUD_NOT_CONFIGURED', syncedCount: 0 },
      503,
    );
  }

  let body: PushBody;
  try {
    body = (await context.request.json()) as PushBody;
  } catch {
    return jsonResponse({ ok: false, message: 'Payload JSON tidak valid.' }, 400);
  }

  const nowIso = new Date().toISOString();
  const deviceId = (body.deviceId ?? 'unknown-device').slice(0, 80);
  const updatedBy = (body.updatedBy ?? 'POS Client').slice(0, 100);
  const rawChanges = Array.isArray(body.changes) ? body.changes : [];

  const encoder = new TextEncoder();
  const collectionRows = rawChanges
    .filter((item): item is { key: string; payload: unknown } => {
      return typeof item?.key === 'string' && ALLOWED_SYNC_KEYS.has(item.key);
    })
    .map((item) => {
      const normalizedPayload = item.payload === undefined ? null : item.payload;
      const serialized = JSON.stringify(normalizedPayload);
      const recordCount = Array.isArray(normalizedPayload)
        ? normalizedPayload.length
        : normalizedPayload === null
          ? 0
          : 1;
      return {
        collection_key: item.key,
        payload: normalizedPayload,
        record_count: recordCount,
        byte_size: encoder.encode(serialized).length,
        device_id: deviceId,
        updated_by: updatedBy,
        version: Date.now(),
        updated_at: nowIso,
      };
    });

  try {
    if (collectionRows.length > 0) {
      const upsertRes = await supabaseRest(
        context.env,
        '/rest/v1/pos_sync_collections?on_conflict=collection_key',
        {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify(collectionRows),
        },
      );

      if (!upsertRes.ok) {
        return jsonResponse(
          { ok: false, message: 'Gagal menyimpan data sinkronisasi ke PostgreSQL.' },
          502,
        );
      }
    }

    const summaries = Array.isArray(body.dailySummaries)
      ? body.dailySummaries.filter(
          (row) => typeof row?.summary_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.summary_date),
        )
      : [];

    if (summaries.length > 0) {
      const summaryRows = summaries.map((row) => ({
        summary_date: row.summary_date,
        paid_orders_count: Number(row.paid_orders_count) || 0,
        voided_orders_count: Number(row.voided_orders_count) || 0,
        items_sold_count: Number(row.items_sold_count) || 0,
        gross_sales: Number(row.gross_sales) || 0,
        discount_total: Number(row.discount_total) || 0,
        tax_total: Number(row.tax_total) || 0,
        net_sales: Number(row.net_sales) || 0,
        cash_total: Number(row.cash_total) || 0,
        qris_total: Number(row.qris_total) || 0,
        edc_total: Number(row.edc_total) || 0,
        updated_at: nowIso,
      }));

      await supabaseRest(
        context.env,
        '/rest/v1/daily_sales_summaries?on_conflict=summary_date',
        {
          method: 'POST',
          headers: {
            Prefer: 'resolution=merge-duplicates,return=minimal',
          },
          body: JSON.stringify(summaryRows),
        },
      );
    }

    return jsonResponse({
      ok: true,
      syncedCount: collectionRows.length,
      serverTime: nowIso,
    });
  } catch {
    return jsonResponse(
      { ok: false, message: 'Koneksi ke PostgreSQL terputus saat menyimpan data.' },
      502,
    );
  }
}

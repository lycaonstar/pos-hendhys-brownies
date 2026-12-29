import { COMPLETED_ORDERS_STORAGE_KEY, type CompletedOrder } from '../types/pos';
import { getLocalDateKey } from './orderNumber';

export const ARCHIVED_SUMMARIES_STORAGE_KEY = 'hb_archived_daily_summaries';
export const FREE_TIER_LIMIT_BYTES = 500 * 1024 * 1024; // 500 MB
const ESTIMATED_BYTES_PER_ORDER = 1600;

export const BACKUP_COLLECTION_KEYS: readonly string[] = [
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
  ARCHIVED_SUMMARIES_STORAGE_KEY,
];

export interface DailySalesSummary {
  summary_date: string;
  paid_orders_count: number;
  voided_orders_count: number;
  items_sold_count: number;
  gross_sales: number;
  discount_total: number;
  tax_total: number;
  net_sales: number;
  cash_total: number;
  qris_total: number;
  edc_total: number;
  updated_at?: string;
}

export interface StorageHealthReport {
  localBytes: number;
  effectiveBytes: number;
  limitBytes: number;
  usagePercent: number;
  activeOrdersCount: number;
  archivedDaysCount: number;
  archivedPaidOrdersCount: number;
  archivedNetSales: number;
  estimatedRemainingOrders: number;
  needsArchiveWarning: boolean;
}

export interface ArchiveResult {
  archivedCount: number;
  remainingCount: number;
  freedBytes: number;
  summariesUpdated: number;
}

interface BackupSnapshot {
  schemaVersion: number;
  exportedAt: string;
  store: string;
  collections: Record<string, unknown>;
}

const textEncoder = new TextEncoder();

function measureStringBytes(value: string): number {
  return textEncoder.encode(value).length;
}

function readJsonFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 150);
}

function dispatchLocalStorageEvent(key: string | null, newValue: string | null): void {
  try {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
  } catch {
    // Abaikan jika browser tidak mendukung konstruksi manual StorageEvent
  }
}

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 100 ? 0 : 2)} MB`;
}

export function getArchivedDailySummaries(): DailySalesSummary[] {
  const raw = readJsonFromStorage<unknown>(ARCHIVED_SUMMARIES_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return (raw as DailySalesSummary[]).filter(
    (item) => item && typeof item === 'object' && typeof item.summary_date === 'string',
  );
}

export function getActiveCompletedOrders(): CompletedOrder[] {
  const raw = readJsonFromStorage<unknown>(COMPLETED_ORDERS_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  return (raw as CompletedOrder[]).filter((order) => order && typeof order === 'object');
}

export function getStorageHealthReport(remoteDbBytes?: number | null): StorageHealthReport {
  let localBytes = 0;
  try {
    for (const key of BACKUP_COLLECTION_KEYS) {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        localBytes += measureStringBytes(raw);
      }
    }
  } catch {
    localBytes = 0;
  }

  const effectiveBytes = Math.max(
    localBytes,
    typeof remoteDbBytes === 'number' && Number.isFinite(remoteDbBytes) ? remoteDbBytes : 0,
  );
  const usagePercent = Math.min(100, (effectiveBytes / FREE_TIER_LIMIT_BYTES) * 100);

  const activeOrders = getActiveCompletedOrders();
  const summaries = getArchivedDailySummaries();

  let archivedPaidOrdersCount = 0;
  let archivedNetSales = 0;
  for (const row of summaries) {
    archivedPaidOrdersCount += Number(row.paid_orders_count) || 0;
    archivedNetSales += Number(row.net_sales) || 0;
  }

  const remainingBytes = Math.max(0, FREE_TIER_LIMIT_BYTES - effectiveBytes);
  const estimatedRemainingOrders = Math.floor(remainingBytes / ESTIMATED_BYTES_PER_ORDER);

  return {
    localBytes,
    effectiveBytes,
    limitBytes: FREE_TIER_LIMIT_BYTES,
    usagePercent,
    activeOrdersCount: activeOrders.length,
    archivedDaysCount: summaries.length,
    archivedPaidOrdersCount,
    archivedNetSales,
    estimatedRemainingOrders,
    needsArchiveWarning: usagePercent >= 70 || activeOrders.length >= 25_000,
  };
}

export function downloadFullBackupJson(): { filename: string; keyCount: number } {
  const collections: Record<string, unknown> = {};
  let keyCount = 0;

  for (const key of BACKUP_COLLECTION_KEYS) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        collections[key] = JSON.parse(raw) as unknown;
        keyCount += 1;
      }
    } catch {
      // Lewati key yang gagal dibaca
    }
  }

  const snapshot: BackupSnapshot = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    store: "Hendhy's Brownies",
    collections,
  };

  const dateKey = getLocalDateKey();
  const filename = `hendhys-pos-backup-${dateKey}.json`;
  triggerFileDownload(
    JSON.stringify(snapshot, null, 2),
    filename,
    'application/json;charset=utf-8',
  );
  return { filename, keyCount };
}

function escapeCsvCell(value: unknown): string {
  const text = String(value ?? '');
  if (/[;"\r\n,]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function exportOrdersToExcelCsv(
  orders?: CompletedOrder[],
  filenamePrefix = 'hendhys-pos-transaksi',
): { filename: string; rowCount: number } {
  const list = orders ?? getActiveCompletedOrders();
  const headers = [
    'ID Pesanan',
    'No. Pesanan',
    'Tanggal',
    'Status',
    'Tipe Pesanan',
    'Metode Bayar',
    'Kasir',
    'Subtotal',
    'Diskon',
    'PPN',
    'Total Bersih',
    'Jumlah Item',
    'Rincian Item',
    'Alasan Void',
  ];

  const rows = list.map((order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    const totalQty = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);
    const itemsText = items
      .map((item) => `${Number(item.qty) || 0}x ${item.name}`)
      .join(' | ');

    return [
      order.id,
      order.invoice,
      order.paidAt ?? order.createdAt,
      order.status === 'voided' ? 'Void' : 'Lunas',
      order.orderType,
      order.paymentMethod,
      order.cashierName,
      Number(order.subtotal) || 0,
      Number(order.discount) || 0,
      Number(order.tax) || 0,
      Number(order.total) || 0,
      totalQty,
      itemsText,
      order.voidReason ?? '',
    ]
      .map(escapeCsvCell)
      .join(';');
  });

  const csvBody = `\uFEFF${[headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n')}`;
  const dateKey = getLocalDateKey();
  const filename = `${filenamePrefix}-${dateKey}.csv`;
  triggerFileDownload(csvBody, filename, 'text/csv;charset=utf-8');
  return { filename, rowCount: list.length };
}

function getOrderDateKey(order: CompletedOrder): string {
  const ts = order.paidAt ?? order.createdAt;
  const parsed = new Date(ts);
  if (Number.isNaN(parsed.getTime())) {
    return getLocalDateKey();
  }
  return getLocalDateKey(parsed);
}

export function archiveAndPurgeOldOrders(keepDays: number): ArchiveResult {
  const allOrders = getActiveCompletedOrders();
  if (allOrders.length === 0) {
    return { archivedCount: 0, remainingCount: 0, freedBytes: 0, summariesUpdated: 0 };
  }

  const todayKey = getLocalDateKey();
  const cutoffMs =
    keepDays <= 0
      ? new Date(`${todayKey}T00:00:00`).getTime()
      : Date.now() - keepDays * 86_400_000;

  const toArchive: CompletedOrder[] = [];
  const toKeep: CompletedOrder[] = [];

  for (const order of allOrders) {
    const orderTime = Date.parse(order.paidAt ?? order.createdAt ?? '');
    if (!Number.isNaN(orderTime) && orderTime < cutoffMs) {
      toArchive.push(order);
    } else {
      toKeep.push(order);
    }
  }

  if (toArchive.length === 0) {
    return {
      archivedCount: 0,
      remainingCount: toKeep.length,
      freedBytes: 0,
      summariesUpdated: 0,
    };
  }

  const existingSummaries = getArchivedDailySummaries();
  const summaryMap = new Map<string, DailySalesSummary>();
  for (const row of existingSummaries) {
    summaryMap.set(row.summary_date, { ...row });
  }

  const touchedDates = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const order of toArchive) {
    const dateKey = getOrderDateKey(order);
    touchedDates.add(dateKey);

    const current = summaryMap.get(dateKey) ?? {
      summary_date: dateKey,
      paid_orders_count: 0,
      voided_orders_count: 0,
      items_sold_count: 0,
      gross_sales: 0,
      discount_total: 0,
      tax_total: 0,
      net_sales: 0,
      cash_total: 0,
      qris_total: 0,
      edc_total: 0,
      updated_at: nowIso,
    };

    if (order.status === 'voided') {
      current.voided_orders_count += 1;
    } else {
      const orderTotal = Number(order.total) || 0;
      const orderSubtotal = Number(order.subtotal) || orderTotal;
      const orderDiscount = Number(order.discount) || 0;
      const orderTax = Number(order.tax) || 0;
      const items = Array.isArray(order.items) ? order.items : [];
      const qtyCount = items.reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

      current.paid_orders_count += 1;
      current.items_sold_count += qtyCount;
      current.gross_sales += orderSubtotal;
      current.discount_total += orderDiscount;
      current.tax_total += orderTax;
      current.net_sales += orderTotal;

      if (order.paymentMethod === 'Tunai') {
        current.cash_total += orderTotal;
      } else if (order.paymentMethod === 'QRIS') {
        current.qris_total += orderTotal;
      } else if (order.paymentMethod === 'Kartu/EDC') {
        current.edc_total += orderTotal;
      }
    }

    current.updated_at = nowIso;
    summaryMap.set(dateKey, current);
  }

  // Unduh arsip JSON & CSV otomatis sebelum mengosongkan ruang transaksi aktif
  const archivePayload = {
    schemaVersion: 1,
    archivedAt: nowIso,
    keepDays,
    archivedOrdersCount: toArchive.length,
    orders: toArchive,
  };
  triggerFileDownload(
    JSON.stringify(archivePayload, null, 2),
    `hendhys-pos-arsip-${todayKey}.json`,
    'application/json;charset=utf-8',
  );
  exportOrdersToExcelCsv(toArchive, 'hendhys-pos-rekap-arsip');

  const previousRaw = window.localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY) ?? '[]';
  const nextRaw = JSON.stringify(toKeep);
  const freedBytes = Math.max(0, measureStringBytes(previousRaw) - measureStringBytes(nextRaw));

  const nextSummaries = Array.from(summaryMap.values()).sort((a, b) =>
    b.summary_date.localeCompare(a.summary_date),
  );
  const nextSummariesRaw = JSON.stringify(nextSummaries);

  window.localStorage.setItem(ARCHIVED_SUMMARIES_STORAGE_KEY, nextSummariesRaw);
  window.localStorage.setItem(COMPLETED_ORDERS_STORAGE_KEY, nextRaw);

  dispatchLocalStorageEvent(ARCHIVED_SUMMARIES_STORAGE_KEY, nextSummariesRaw);
  dispatchLocalStorageEvent(COMPLETED_ORDERS_STORAGE_KEY, nextRaw);

  return {
    archivedCount: toArchive.length,
    remainingCount: toKeep.length,
    freedBytes,
    summariesUpdated: touchedDates.size,
  };
}

export function restoreFromBackupJson(rawJsonText: string): { restoredKeys: number } {
  const parsed = JSON.parse(rawJsonText) as Partial<BackupSnapshot> | null;
  if (!parsed || typeof parsed !== 'object' || !parsed.collections || typeof parsed.collections !== 'object') {
    throw new Error('Format file backup tidak valid. Pastikan file berasal dari ekspor POS Hendhy\'s Brownies.');
  }

  const allowedSet = new Set(BACKUP_COLLECTION_KEYS);
  let restoredKeys = 0;

  for (const [key, value] of Object.entries(parsed.collections)) {
    if (!allowedSet.has(key)) continue;
    const serialized = JSON.stringify(value);
    window.localStorage.setItem(key, serialized);
    restoredKeys += 1;
  }

  if (restoredKeys === 0) {
    throw new Error('Tidak ada data koleksi POS yang dapat dipulihkan dari file ini.');
  }

  dispatchLocalStorageEvent(null, null);
  return { restoredKeys };
}

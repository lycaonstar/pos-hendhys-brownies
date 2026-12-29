import {
  COMPLETED_ORDERS_STORAGE_KEY,
  HELD_ORDERS_STORAGE_KEY,
} from '../types/pos';

export const DAILY_ORDER_COUNTER_KEY = 'hb_daily_order_counter';

interface StoredDailyCounter {
  date: string;
  lastNumber: number;
}

interface OrderNumberCandidate {
  id?: string;
  invoice?: string;
  status?: string;
  createdAt?: string;
  heldAt?: string;
  paidAt?: string;
}

export interface ReindexUnpaidOrdersResult<T extends OrderNumberCandidate> {
  heldOrders: T[];
  nextActiveOrderNumber: number;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCompactDateKey(date: Date = new Date()): string {
  return getLocalDateKey(date).replace(/-/g, '');
}

export function isSameLocalDate(isoDate?: string, dateKey: string = getLocalDateKey()): boolean {
  if (!isoDate) return false;
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return false;
  return getLocalDateKey(parsed) === dateKey;
}

export function formatOrderNumber(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  return `Pesanan ${String(safeSeq).padStart(2, '0')}`;
}

export function formatOrderId(seq: number, date: Date | string = new Date()): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  const compactDate =
    typeof date === 'string'
      ? date.replace(/-/g, '')
      : getCompactDateKey(date);
  return `${compactDate}-${String(safeSeq).padStart(2, '0')}`;
}

export function getOrderDisplayLabel(invoice?: string): string {
  const trimmed = typeof invoice === 'string' ? invoice.trim() : '';
  return trimmed || '-';
}

export function formatOrderReference(invoice?: string): string {
  const label = getOrderDisplayLabel(invoice);
  if (/^Pesanan\s+\d+$/i.test(label)) {
    return label;
  }
  return `Pesanan ${label}`;
}

function safeReadArray(key: string): OrderNumberCandidate[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as OrderNumberCandidate[]) : [];
  } catch {
    return [];
  }
}

export function readStoredDailyCounter(dateKey: string = getLocalDateKey()): number {
  try {
    const raw = window.localStorage.getItem(DAILY_ORDER_COUNTER_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Partial<StoredDailyCounter> | null;
    if (!parsed || parsed.date !== dateKey) return 0;
    const num = Number(parsed.lastNumber);
    return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
  } catch {
    return 0;
  }
}

export function persistDailyOrderCounter(
  seq: number,
  dateKey: string = getLocalDateKey(),
): void {
  try {
    const current = readStoredDailyCounter(dateKey);
    const next = Math.max(current, Math.max(0, Math.floor(seq)));
    const payload: StoredDailyCounter = { date: dateKey, lastNumber: next };
    window.localStorage.setItem(DAILY_ORDER_COUNTER_KEY, JSON.stringify(payload));
  } catch {
    // Abaikan error kuota/akses localStorage
  }
}

function extractTodayOrderSequence(
  order: OrderNumberCandidate | null | undefined,
  dateKey: string,
  compactDate: string,
): number {
  if (!order || typeof order !== 'object') return 0;

  if (typeof order.id === 'string') {
    const idMatch = order.id.match(/^(\d{8})-(\d+)$/);
    if (idMatch && idMatch[1] === compactDate) {
      const seq = Number(idMatch[2]);
      if (Number.isFinite(seq) && seq > 0) return Math.floor(seq);
    }
  }

  const timestamp = order.paidAt ?? order.heldAt ?? order.createdAt;
  if (typeof order.invoice === 'string' && isSameLocalDate(timestamp, dateKey)) {
    const labelMatch = order.invoice.trim().match(/^Pesanan\s+(\d+)$/i);
    if (labelMatch) {
      const seq = Number(labelMatch[1]);
      if (Number.isFinite(seq) && seq > 0) return Math.floor(seq);
    }
  }

  return 0;
}

function getPaidOrderNumbersForDate(todayKey: string): Set<number> {
  const compactDate = todayKey.replace(/-/g, '');
  const usedNumbers = new Set<number>();
  const completedOrders = safeReadArray(COMPLETED_ORDERS_STORAGE_KEY);
  for (const order of completedOrders) {
    if (!order || (order.status !== 'paid' && order.status !== 'voided')) continue;
    const seq = extractTodayOrderSequence(order, todayKey, compactDate);
    if (seq > 0) usedNumbers.add(seq);
  }
  return usedNumbers;
}

export function reindexUnpaidOrders<T extends OrderNumberCandidate>(
  todayKey: string,
  heldOrders: T[],
): ReindexUnpaidOrdersResult<T> {
  const compactDate = todayKey.replace(/-/g, '');
  const usedNumbers = getPaidOrderNumbersForDate(todayKey);

  const todayHeld: Array<{ order: T; seq: number; time: number }> = [];
  const otherHeld: T[] = [];

  for (const order of heldOrders) {
    const seq = extractTodayOrderSequence(order, todayKey, compactDate);
    if (seq > 0) {
      const time = Date.parse(order.heldAt ?? order.createdAt ?? '');
      todayHeld.push({
        order,
        seq,
        time: Number.isNaN(time) ? Number.POSITIVE_INFINITY : time,
      });
    } else {
      otherHeld.push(order);
    }
  }

  todayHeld.sort((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    return a.seq - b.seq;
  });

  let nextSeq = 1;
  const reindexedToday: T[] = todayHeld.map(({ order }) => {
    while (usedNumbers.has(nextSeq)) {
      nextSeq += 1;
    }
    const assignedSeq = nextSeq;
    usedNumbers.add(assignedSeq);
    nextSeq += 1;

    return {
      ...order,
      id: formatOrderId(assignedSeq, todayKey),
      invoice: formatOrderNumber(assignedSeq),
    };
  });

  while (usedNumbers.has(nextSeq)) {
    nextSeq += 1;
  }

  return {
    heldOrders: [...reindexedToday, ...otherHeld],
    nextActiveOrderNumber: nextSeq,
  };
}

export function getNextAvailableOrderNumber(
  todayKey: string = getLocalDateKey(),
  excludedActiveOrderNo?: number,
): number {
  const compactDate = todayKey.replace(/-/g, '');
  const usedNumbers = getPaidOrderNumbersForDate(todayKey);

  if (
    typeof excludedActiveOrderNo === 'number' &&
    Number.isFinite(excludedActiveOrderNo) &&
    excludedActiveOrderNo > 0
  ) {
    usedNumbers.add(Math.floor(excludedActiveOrderNo));
  }

  const heldOrders = safeReadArray(HELD_ORDERS_STORAGE_KEY);
  for (const order of heldOrders) {
    const seq = extractTodayOrderSequence(order, todayKey, compactDate);
    if (seq > 0) usedNumbers.add(seq);
  }

  let candidate = 1;
  while (usedNumbers.has(candidate)) {
    candidate += 1;
  }
  return candidate;
}

export function extractOrderSequenceFromInvoice(
  invoice?: string,
  id?: string,
  todayKey: string = getLocalDateKey(),
): number {
  const compactDate = todayKey.replace(/-/g, '');
  return extractTodayOrderSequence({ id, invoice, createdAt: `${todayKey}T00:00:00` }, todayKey, compactDate);
}

export function getNextDailyOrderNumber(
  heldOrders?: OrderNumberCandidate[],
  completedOrders?: OrderNumberCandidate[],
  minCandidate = 1,
): number {
  const todayKey = getLocalDateKey();
  const compactDate = todayKey.replace(/-/g, '');
  const usedNumbers = new Set<number>();

  const held = heldOrders ?? safeReadArray(HELD_ORDERS_STORAGE_KEY);
  const completed = completedOrders ?? safeReadArray(COMPLETED_ORDERS_STORAGE_KEY);

  for (const order of held) {
    const seq = extractTodayOrderSequence(order, todayKey, compactDate);
    if (seq > 0) usedNumbers.add(seq);
  }

  for (const order of completed) {
    if (order && 'status' in order && order.status && order.status !== 'paid' && order.status !== 'voided') continue;
    const seq = extractTodayOrderSequence(order, todayKey, compactDate);
    if (seq > 0) usedNumbers.add(seq);
  }

  let candidate = Math.max(1, Math.floor(minCandidate));
  while (usedNumbers.has(candidate)) {
    candidate += 1;
  }
  return candidate;
}

import { COMPLETED_ORDERS_STORAGE_KEY, type CompletedOrder } from '../types/pos';
import { getOrderDisplayLabel } from './orderNumber';
import { restoreStockForVoid } from './stockService';

// TODO (Backend): ganti dengan API Cloudflare Workers + PostgreSQL
export type ApprovalType = 'void' | 'discount';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'expired';

export interface ApprovalRequest {
  id: string;
  type: ApprovalType;
  status: ApprovalStatus;
  orderId?: string;
  orderLabel: string;
  orderTotal: number;
  requestedDiscount?: number;
  reason: string;
  cashierName: string;
  createdAt: number;
  expiresAt: number;
  resolvedAt?: number;
  resolvedBy?: string;
  rejectionNote?: string;
}

export interface CreateApprovalRequestPayload {
  type: ApprovalType;
  orderId?: string;
  orderLabel: string;
  orderTotal: number;
  requestedDiscount?: number;
  reason: string;
  cashierName: string;
}

export const APPROVAL_STORAGE_KEY = 'hb_approval_requests';
const APPROVAL_TTL_MS = 5 * 60 * 1000;

function readRawApprovalRequests(): ApprovalRequest[] {
  try {
    const raw = window.localStorage.getItem(APPROVAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ApprovalRequest[]) : [];
  } catch {
    return [];
  }
}

function saveApprovalRequests(requests: ApprovalRequest[]): void {
  try {
    window.localStorage.setItem(APPROVAL_STORAGE_KEY, JSON.stringify(requests));
  } catch {
    // Abaikan error akses localStorage
  }
}

export function getApprovalRequests(): ApprovalRequest[] {
  const now = Date.now();
  const rawList = readRawApprovalRequests();
  let hasExpiredChange = false;

  const normalized = rawList.map((item) => {
    if (item && item.status === 'pending' && now > item.expiresAt) {
      hasExpiredChange = true;
      return { ...item, status: 'expired' as const };
    }
    return item;
  });

  if (hasExpiredChange) {
    saveApprovalRequests(normalized);
  }

  return normalized
    .filter((item): item is ApprovalRequest => Boolean(item && typeof item === 'object' && item.id))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function getApprovalRequestById(id: string): ApprovalRequest | null {
  if (!id) return null;
  const list = getApprovalRequests();
  return list.find((item) => item.id === id) ?? null;
}

export function getPendingVoidRequest(orderId: string): ApprovalRequest | null {
  if (!orderId) return null;
  const list = getApprovalRequests();
  return (
    list.find(
      (item) => item.type === 'void' && item.status === 'pending' && item.orderId === orderId,
    ) ?? null
  );
}

export function createApprovalRequest(payload: CreateApprovalRequestPayload): ApprovalRequest {
  const createdAt = Date.now();
  const newRequest: ApprovalRequest = {
    id: `req-${createdAt}-${Math.floor(Math.random() * 1000)}`,
    type: payload.type,
    status: 'pending',
    ...(payload.orderId ? { orderId: payload.orderId } : {}),
    orderLabel: payload.orderLabel,
    orderTotal: payload.orderTotal,
    ...(typeof payload.requestedDiscount === 'number'
      ? { requestedDiscount: payload.requestedDiscount }
      : {}),
    reason: payload.reason.trim(),
    cashierName: payload.cashierName.trim() || 'Kasir',
    createdAt,
    expiresAt: createdAt + APPROVAL_TTL_MS,
  };

  const current = getApprovalRequests();
  saveApprovalRequests([newRequest, ...current]);
  return newRequest;
}

export function approveApprovalRequest(id: string, supervisorName: string): ApprovalRequest | null {
  const now = Date.now();
  const list = getApprovalRequests();
  const target = list.find((item) => item.id === id);

  if (!target || target.status !== 'pending' || now > target.expiresAt) {
    return null;
  }

  const resolvedBy = supervisorName.trim() || 'Supervisor';
  const updatedRequest: ApprovalRequest = {
    ...target,
    status: 'approved',
    resolvedAt: now,
    resolvedBy,
  };

  const updatedList = list.map((item) => (item.id === id ? updatedRequest : item));
  saveApprovalRequests(updatedList);

  if (target.type === 'void' && target.orderId) {
    try {
      const rawOrders = window.localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY);
      if (rawOrders) {
        const parsedOrders = JSON.parse(rawOrders) as unknown;
        if (Array.isArray(parsedOrders)) {
          const voidedAt = new Date().toISOString();
          const requester = (target.cashierName ?? '').trim();
          const approver = resolvedBy.trim();
          const voidAuditActor =
            requester && requester.toLowerCase() !== approver.toLowerCase()
              ? `${requester} (Disetujui: ${approver})`
              : approver || requester || 'Supervisor';
          const voidedOrders: CompletedOrder[] = [];
          let changed = false;
          const nextOrders = (parsedOrders as CompletedOrder[]).map((order) => {
            if (order && order.id === target.orderId && order.status === 'paid') {
              changed = true;
              voidedOrders.push(order);
              return {
                ...order,
                status: 'voided' as const,
                voidReason: target.reason,
                voidedAt,
                voidedBy: voidAuditActor,
              };
            }
            return order;
          });
          if (changed) {
            window.localStorage.setItem(
              COMPLETED_ORDERS_STORAGE_KEY,
              JSON.stringify(nextOrders),
            );
            for (const order of voidedOrders) {
              if (Array.isArray(order.items) && order.items.length > 0) {
                restoreStockForVoid(
                  order.items.map((item) => ({ productId: item.productId, qty: item.qty })),
                  getOrderDisplayLabel(order.invoice),
                  voidAuditActor,
                );
              }
            }
          }
        }
      }
    } catch {
      // Abaikan error akses localStorage
    }
  }

  return updatedRequest;
}

export function rejectApprovalRequest(
  id: string,
  supervisorName: string,
  rejectionNote?: string,
): ApprovalRequest | null {
  const now = Date.now();
  const list = getApprovalRequests();
  const target = list.find((item) => item.id === id);

  if (!target || target.status !== 'pending') {
    return null;
  }

  const trimmedNote = rejectionNote?.trim();
  const updatedRequest: ApprovalRequest = {
    ...target,
    status: 'rejected',
    resolvedAt: now,
    resolvedBy: supervisorName.trim() || 'Supervisor',
    ...(trimmedNote ? { rejectionNote: trimmedNote } : {}),
  };

  const updatedList = list.map((item) => (item.id === id ? updatedRequest : item));
  saveApprovalRequests(updatedList);
  return updatedRequest;
}

export function cancelApprovalRequest(id: string): ApprovalRequest | null {
  const list = getApprovalRequests();
  const target = list.find((item) => item.id === id);

  if (!target || target.status !== 'pending') {
    return null;
  }

  const updatedRequest: ApprovalRequest = {
    ...target,
    status: 'cancelled',
  };

  const updatedList = list.map((item) => (item.id === id ? updatedRequest : item));
  saveApprovalRequests(updatedList);
  return updatedRequest;
}

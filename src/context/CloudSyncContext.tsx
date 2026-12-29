import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ARCHIVED_SUMMARIES_STORAGE_KEY,
  BACKUP_COLLECTION_KEYS,
  getArchivedDailySummaries,
  type DailySalesSummary,
} from '../utils/archiveService';

export type CloudSyncStatus =
  | 'local'
  | 'connecting'
  | 'synced'
  | 'syncing'
  | 'offline'
  | 'error';

interface CloudSyncContextValue {
  cloudConnected: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  remoteDbBytes: number | null;
  deviceId: string;
  syncNow: () => Promise<void>;
}

interface HealthResponse {
  ok?: boolean;
  cloudConnected?: boolean;
  mode?: string;
  dbBytes?: number | null;
}

interface PulledCollectionRow {
  collection_key: string;
  payload: unknown;
  version?: number;
  device_id?: string;
  updated_at?: string;
}

interface PullResponse {
  ok?: boolean;
  serverTime?: string;
  collections?: PulledCollectionRow[];
  dailySummaries?: DailySalesSummary[];
}

const SYNCED_KEYS_SET = new Set<string>(BACKUP_COLLECTION_KEYS);
const URGENT_KEYS_SET = new Set<string>([
  'hb_approval_requests',
  'hb_completed_orders',
  'hb_held_orders',
  'hb_active_shift',
]);
const DEVICE_ID_STORAGE_KEY = 'hendhys_pos_device_id';
const POLL_INTERVAL_MS = 4_000;
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const PUBLIC_API_KEY = (import.meta.env.VITE_PUBLIC_API_KEY ?? '').trim();

function buildApiHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Accept: 'application/json',
    ...(PUBLIC_API_KEY ? { apikey: PUBLIC_API_KEY } : {}),
    ...extra,
  };
}

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 6) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev-${crypto.randomUUID().slice(0, 12)}`
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev-ephemeral-${Date.now().toString(36)}`;
  }
}

function readCurrentActorLabel(): string {
  try {
    const raw = window.sessionStorage.getItem('hendhys_pos_auth_session');
    if (!raw) return 'POS Client';
    const parsed = JSON.parse(raw) as { user?: { displayLabel?: string; name?: string } };
    return parsed.user?.displayLabel ?? parsed.user?.name ?? 'POS Client';
  } catch {
    return 'POS Client';
  }
}

function isJsonResponse(response: Response): boolean {
  const ct = response.headers.get('content-type') ?? '';
  return ct.toLowerCase().includes('application/json');
}

function dispatchStorageChange(key: string, newValue: string | null): void {
  try {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue }));
  } catch {
    // Abaikan jika browser menolak dispatch manual
  }
}

export function CloudSyncProvider({ children }: { children: ReactNode }) {
  const deviceIdRef = useRef<string>(getOrCreateDeviceId());
  const [cloudConnected, setCloudConnected] = useState(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('connecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [remoteDbBytes, setRemoteDbBytes] = useState<number | null>(null);

  const cloudConnectedRef = useRef(false);
  const isApplyingRemoteRef = useRef(false);
  const lastPullServerTimeRef = useRef<string | null>(null);
  const pendingKeysRef = useRef<Set<string>>(new Set());
  const pushTimerRef = useRef<number | null>(null);
  const isPushingRef = useRef(false);
  const isPullingRef = useRef(false);

  const originalSetItemRef = useRef<((key: string, value: string) => void) | null>(null);
  const originalRemoveItemRef = useRef<((key: string) => void) | null>(null);

  const applyRemoteItem = useCallback((key: string, payload: unknown) => {
    const setItemFn =
      originalSetItemRef.current ??
      ((k: string, v: string) => window.localStorage.setItem(k, v));
    const removeItemFn =
      originalRemoveItemRef.current ??
      ((k: string) => window.localStorage.removeItem(k));

    isApplyingRemoteRef.current = true;
    try {
      if (payload === null || payload === undefined) {
        const current = window.localStorage.getItem(key);
        if (current !== null) {
          removeItemFn(key);
          dispatchStorageChange(key, null);
        }
        return;
      }

      const serialized = JSON.stringify(payload);
      const current = window.localStorage.getItem(key);
      if (current === serialized) {
        return;
      }

      setItemFn(key, serialized);
      dispatchStorageChange(key, serialized);
    } finally {
      isApplyingRemoteRef.current = false;
    }
  }, []);

  const flushPendingPush = useCallback(async () => {
    if (!cloudConnectedRef.current || isPushingRef.current) return;
    if (pendingKeysRef.current.size === 0) return;

    if (!navigator.onLine) {
      setSyncStatus('offline');
      return;
    }

    const keysToPush = Array.from(pendingKeysRef.current);
    pendingKeysRef.current.clear();

    const changes: Array<{ key: string; payload: unknown }> = [];
    let dailySummaries: DailySalesSummary[] | undefined;

    for (const key of keysToPush) {
      const raw = window.localStorage.getItem(key);
      if (raw === null) {
        changes.push({ key, payload: null });
        continue;
      }

      try {
        const parsed = JSON.parse(raw) as unknown;
        changes.push({ key, payload: parsed });
        if (key === ARCHIVED_SUMMARIES_STORAGE_KEY && Array.isArray(parsed)) {
          dailySummaries = parsed as DailySalesSummary[];
        }
      } catch {
        // Lewati JSON rusak
      }
    }

    if (changes.length === 0) return;

    isPushingRef.current = true;
    setSyncStatus('syncing');

    try {
      const response = await fetch(`${API_BASE}/api/sync/push`, {
        method: 'POST',
        headers: buildApiHeaders({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify({
          deviceId: deviceIdRef.current,
          updatedBy: readCurrentActorLabel(),
          changes,
          ...(dailySummaries && dailySummaries.length > 0 ? { dailySummaries } : {}),
        }),
      });

      if (!response.ok || !isJsonResponse(response)) {
        for (const key of keysToPush) pendingKeysRef.current.add(key);
        setSyncStatus('error');
        return;
      }

      const data = (await response.json()) as { ok?: boolean; serverTime?: string };
      if (!data.ok) {
        for (const key of keysToPush) pendingKeysRef.current.add(key);
        setSyncStatus('error');
        return;
      }

      setLastSyncedAt(data.serverTime ?? new Date().toISOString());
      setSyncStatus('synced');
    } catch {
      for (const key of keysToPush) pendingKeysRef.current.add(key);
      setSyncStatus(navigator.onLine ? 'error' : 'offline');
    } finally {
      isPushingRef.current = false;
    }
  }, []);

  const schedulePush = useCallback(
    (key: string) => {
      if (!cloudConnectedRef.current) return;
      pendingKeysRef.current.add(key);

      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
      }

      const delay = URGENT_KEYS_SET.has(key) ? 150 : 600;
      pushTimerRef.current = window.setTimeout(() => {
        pushTimerRef.current = null;
        void flushPendingPush();
      }, delay);
    },
    [flushPendingPush],
  );

  const pushInitialLocalState = useCallback(async () => {
    const hasAnyLocalData = BACKUP_COLLECTION_KEYS.some((key) => {
      const raw = window.localStorage.getItem(key);
      return raw !== null && raw !== '[]' && raw !== '{}';
    });

    if (!hasAnyLocalData) return;

    for (const key of BACKUP_COLLECTION_KEYS) {
      if (window.localStorage.getItem(key) !== null) {
        pendingKeysRef.current.add(key);
      }
    }

    const existingSummaries = getArchivedDailySummaries();
    if (existingSummaries.length > 0) {
      pendingKeysRef.current.add(ARCHIVED_SUMMARIES_STORAGE_KEY);
    }

    await flushPendingPush();
  }, [flushPendingPush]);

  const pullFromCloud = useCallback(
    async (isInitial = false) => {
      if (!cloudConnectedRef.current || isPullingRef.current) return;
      if (!navigator.onLine) {
        setSyncStatus('offline');
        return;
      }

      isPullingRef.current = true;
      try {
        const sinceParam =
          !isInitial && lastPullServerTimeRef.current
            ? `?since=${encodeURIComponent(lastPullServerTimeRef.current)}`
            : '';

        const response = await fetch(`${API_BASE}/api/sync/pull${sinceParam}`, {
          method: 'GET',
          cache: 'no-store',
          headers: buildApiHeaders(),
        });

        if (!response.ok || !isJsonResponse(response)) {
          setSyncStatus('error');
          return;
        }

        const data = (await response.json()) as PullResponse;
        if (!data.ok) {
          setSyncStatus('error');
          return;
        }

        const collections = Array.isArray(data.collections) ? data.collections : [];

        if (isInitial && collections.length === 0) {
          await pushInitialLocalState();
        } else {
          for (const row of collections) {
            if (!row || !SYNCED_KEYS_SET.has(row.collection_key)) continue;
            if (!isInitial && row.device_id === deviceIdRef.current) continue;
            if (pendingKeysRef.current.has(row.collection_key)) continue;
            applyRemoteItem(row.collection_key, row.payload);
          }

          if (
            isInitial &&
            Array.isArray(data.dailySummaries) &&
            data.dailySummaries.length > 0 &&
            !pendingKeysRef.current.has(ARCHIVED_SUMMARIES_STORAGE_KEY)
          ) {
            applyRemoteItem(ARCHIVED_SUMMARIES_STORAGE_KEY, data.dailySummaries);
          }
        }

        if (data.serverTime) {
          lastPullServerTimeRef.current = data.serverTime;
          setLastSyncedAt(data.serverTime);
        }

        setSyncStatus('synced');
      } catch {
        setSyncStatus(navigator.onLine ? 'error' : 'offline');
      } finally {
        isPullingRef.current = false;
      }
    },
    [applyRemoteItem, pushInitialLocalState],
  );

  const probeHealthAndConnect = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/api/health`, {
        method: 'GET',
        cache: 'no-store',
        headers: buildApiHeaders(),
      });

      if (!response.ok || !isJsonResponse(response)) {
        cloudConnectedRef.current = false;
        setCloudConnected(false);
        setSyncStatus('local');
        return false;
      }

      const data = (await response.json()) as HealthResponse;
      const connected = Boolean(data.cloudConnected);
      cloudConnectedRef.current = connected;
      setCloudConnected(connected);

      if (typeof data.dbBytes === 'number' && Number.isFinite(data.dbBytes)) {
        setRemoteDbBytes(data.dbBytes);
      }

      if (!connected) {
        setSyncStatus('local');
        return false;
      }

      await pullFromCloud(true);
      return true;
    } catch {
      cloudConnectedRef.current = false;
      setCloudConnected(false);
      setSyncStatus(navigator.onLine ? 'local' : 'offline');
      return false;
    }
  }, [pullFromCloud]);

  const syncNow = useCallback(async () => {
    if (!cloudConnectedRef.current) {
      await probeHealthAndConnect();
      return;
    }
    setSyncStatus('syncing');
    await flushPendingPush();
    await pullFromCloud(false);

    try {
      const healthRes = await fetch(`${API_BASE}/api/health`, {
        method: 'GET',
        cache: 'no-store',
        headers: buildApiHeaders(),
      });
      if (healthRes.ok && isJsonResponse(healthRes)) {
        const data = (await healthRes.json()) as HealthResponse;
        if (typeof data.dbBytes === 'number' && Number.isFinite(data.dbBytes)) {
          setRemoteDbBytes(data.dbBytes);
        }
      }
    } catch {
      // Abaikan kegagalan refresh ukuran DB
    }
  }, [flushPendingPush, probeHealthAndConnect, pullFromCloud]);

  // Intercept localStorage writes agar semua modul POS otomatis sinkron ke PostgreSQL
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const storageProto = Storage.prototype;
    const origSetItem = storageProto.setItem;
    const origRemoveItem = storageProto.removeItem;

    originalSetItemRef.current = (key: string, value: string) =>
      origSetItem.call(window.localStorage, key, value);
    originalRemoveItemRef.current = (key: string) =>
      origRemoveItem.call(window.localStorage, key);

    storageProto.setItem = function patchedSetItem(this: Storage, key: string, value: string) {
      origSetItem.call(this, key, value);
      if (
        this === window.localStorage &&
        !isApplyingRemoteRef.current &&
        SYNCED_KEYS_SET.has(key)
      ) {
        schedulePush(key);
      }
    };

    storageProto.removeItem = function patchedRemoveItem(this: Storage, key: string) {
      origRemoveItem.call(this, key);
      if (
        this === window.localStorage &&
        !isApplyingRemoteRef.current &&
        SYNCED_KEYS_SET.has(key)
      ) {
        schedulePush(key);
      }
    };

    return () => {
      storageProto.setItem = origSetItem;
      storageProto.removeItem = origRemoveItem;
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
    };
  }, [schedulePush]);

  // Cek kesehatan cloud saat aplikasi dibuka & polling perubahan perangkat lain tiap 4 detik
  useEffect(() => {
    if (typeof window === 'undefined') return;

    void probeHealthAndConnect();

    const intervalId = window.setInterval(() => {
      if (cloudConnectedRef.current && document.visibilityState === 'visible' && navigator.onLine) {
        void pullFromCloud(false);
      }
    }, POLL_INTERVAL_MS);

    const handleOnline = () => {
      if (cloudConnectedRef.current) {
        void flushPendingPush().then(() => pullFromCloud(false));
      } else {
        void probeHealthAndConnect();
      }
    };

    const handleOffline = () => {
      setSyncStatus('offline');
    };

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        cloudConnectedRef.current &&
        navigator.onLine
      ) {
        void pullFromCloud(false);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushPendingPush, probeHealthAndConnect, pullFromCloud]);

  const value = useMemo<CloudSyncContextValue>(
    () => ({
      cloudConnected,
      syncStatus,
      lastSyncedAt,
      remoteDbBytes,
      deviceId: deviceIdRef.current,
      syncNow,
    }),
    [cloudConnected, syncStatus, lastSyncedAt, remoteDbBytes, syncNow],
  );

  return <CloudSyncContext.Provider value={value}>{children}</CloudSyncContext.Provider>;
}

export function useCloudSync(): CloudSyncContextValue {
  const ctx = useContext(CloudSyncContext);
  if (!ctx) {
    throw new Error('useCloudSync harus digunakan di dalam CloudSyncProvider.');
  }
  return ctx;
}

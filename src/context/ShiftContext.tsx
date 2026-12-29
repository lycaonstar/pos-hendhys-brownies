import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  SHIFT_HISTORY_STORAGE_KEY,
  type OpenShiftInput,
  type ShiftCloseSummary,
  type ShiftName,
  type ShiftRecord,
} from '../types/shift';

export const MIN_OPENING_CASH = 500_000;
const ACTIVE_SHIFT_STORAGE_KEY = 'hb_active_shift';
const VALID_SHIFT_NAMES: ReadonlyArray<ShiftName> = [
  'Shift Pagi',
  'Shift Sore',
  'Shift Malam',
];

interface ShiftContextValue {
  activeShift: ShiftRecord | null;
  hasOpenShift: boolean;
  openShift: (input: OpenShiftInput) => ShiftRecord;
  closeShift: (actualCash: number, summary?: ShiftCloseSummary) => ShiftRecord | null;
}

const ShiftContext = createContext<ShiftContextValue | null>(null);

function isValidShiftRecord(value: unknown): value is ShiftRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.length > 0 &&
    typeof candidate.cashierId === 'string' &&
    typeof candidate.cashierName === 'string' &&
    typeof candidate.shiftName === 'string' &&
    VALID_SHIFT_NAMES.includes(candidate.shiftName as ShiftName) &&
    typeof candidate.openingCash === 'number' &&
    Number.isFinite(candidate.openingCash) &&
    typeof candidate.cashSales === 'number' &&
    Number.isFinite(candidate.cashSales) &&
    typeof candidate.openedAt === 'string' &&
    candidate.status === 'open'
  );
}

function readStoredShift(): ShiftRecord | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_SHIFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!isValidShiftRecord(parsed)) {
      window.localStorage.removeItem(ACTIVE_SHIFT_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function createShiftId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `shift-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ShiftProvider({ children }: { children: ReactNode }) {
  const [activeShift, setActiveShift] = useState<ShiftRecord | null>(() => readStoredShift());

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === ACTIVE_SHIFT_STORAGE_KEY || event.key === null) {
        setActiveShift(readStoredShift());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const openShift = useCallback((input: OpenShiftInput): ShiftRecord => {
    const cleanOpeningCash = Math.round(input.openingCash);
    if (!Number.isFinite(cleanOpeningCash) || cleanOpeningCash < MIN_OPENING_CASH) {
      throw new Error('Modal awal kas minimal Rp 500.000 untuk membuka shift.');
    }

    const record: ShiftRecord = {
      id: createShiftId(),
      cashierId: input.cashierId,
      cashierName: input.cashierName,
      shiftName: input.shiftName,
      openingCash: cleanOpeningCash,
      cashSales: 0,
      note: (input.note ?? '').trim(),
      openedAt: new Date().toISOString(),
      status: 'open',
    };

    try {
      window.localStorage.setItem(ACTIVE_SHIFT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Abaikan error kuota/akses localStorage agar UI tetap berjalan
    }

    setActiveShift(record);
    return record;
  }, []);

  const closeShift = useCallback(
    (actualCash: number, summary?: ShiftCloseSummary): ShiftRecord | null => {
      if (!activeShift) return null;

      const expectedCash = activeShift.openingCash + activeShift.cashSales;
      const cleanActual = Math.max(0, Math.round(actualCash));
      const cashDifference = cleanActual - expectedCash;

      const closedRecord: ShiftRecord = {
        ...activeShift,
        status: 'closed',
        closedAt: new Date().toISOString(),
        actualCash: cleanActual,
        expectedCash,
        cashDifference,
        ...(summary ? { summary } : {}),
      };

      try {
        const rawHistory = window.localStorage.getItem(SHIFT_HISTORY_STORAGE_KEY);
        const parsedHistory = rawHistory ? (JSON.parse(rawHistory) as unknown) : [];
        const history = Array.isArray(parsedHistory) ? parsedHistory : [];
        window.localStorage.setItem(
          SHIFT_HISTORY_STORAGE_KEY,
          JSON.stringify([closedRecord, ...history]),
        );
      } catch {
        // Abaikan error kuota/akses localStorage
      }

      try {
        window.localStorage.removeItem(ACTIVE_SHIFT_STORAGE_KEY);
      } catch {
        // Abaikan error akses localStorage
      }

      setActiveShift(null);
      return closedRecord;
    },
    [activeShift],
  );

  const value = useMemo<ShiftContextValue>(
    () => ({
      activeShift,
      hasOpenShift: activeShift !== null && activeShift.status === 'open',
      openShift,
      closeShift,
    }),
    [activeShift, openShift, closeShift],
  );

  return <ShiftContext.Provider value={value}>{children}</ShiftContext.Provider>;
}

export function useShift(): ShiftContextValue {
  const context = useContext(ShiftContext);
  if (!context) {
    throw new Error('useShift harus digunakan di dalam ShiftProvider.');
  }
  return context;
}

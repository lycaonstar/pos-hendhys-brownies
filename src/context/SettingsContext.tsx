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
  DEFAULT_STORE_SETTINGS,
  SETTINGS_STORAGE_KEY,
  type StoreSettings,
} from '../types/settings';

interface SettingsContextValue {
  settings: StoreSettings;
  updateSettings: (next: Partial<StoreSettings>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function normalizeTaxRate(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_STORE_SETTINGS.taxRate;
  return Math.min(100, Math.max(0, num));
}

function normalizeSettings(raw: Partial<StoreSettings>): StoreSettings {
  return {
    paperWidthMm: raw.paperWidthMm === 58 ? 58 : raw.paperWidthMm === 80 ? 80 : DEFAULT_STORE_SETTINGS.paperWidthMm,
    autoPrintReceipt:
      typeof raw.autoPrintReceipt === 'boolean'
        ? raw.autoPrintReceipt
        : DEFAULT_STORE_SETTINGS.autoPrintReceipt,
    showLogoOnReceipt:
      typeof raw.showLogoOnReceipt === 'boolean'
        ? raw.showLogoOnReceipt
        : DEFAULT_STORE_SETTINGS.showLogoOnReceipt,
    storeAddress:
      typeof raw.storeAddress === 'string'
        ? raw.storeAddress
        : DEFAULT_STORE_SETTINGS.storeAddress,
    receiptFooter:
      typeof raw.receiptFooter === 'string'
        ? raw.receiptFooter
        : DEFAULT_STORE_SETTINGS.receiptFooter,
    taxEnabled:
      typeof raw.taxEnabled === 'boolean'
        ? raw.taxEnabled
        : DEFAULT_STORE_SETTINGS.taxEnabled,
    taxRate:
      raw.taxRate !== undefined
        ? normalizeTaxRate(raw.taxRate)
        : DEFAULT_STORE_SETTINGS.taxRate,
    qrisImageUrl:
      typeof raw.qrisImageUrl === 'string'
        ? raw.qrisImageUrl
        : DEFAULT_STORE_SETTINGS.qrisImageUrl,
    qrisFileName:
      typeof raw.qrisFileName === 'string'
        ? raw.qrisFileName
        : DEFAULT_STORE_SETTINGS.qrisFileName,
    scannerAutoAdd:
      typeof raw.scannerAutoAdd === 'boolean'
        ? raw.scannerAutoAdd
        : DEFAULT_STORE_SETTINGS.scannerAutoAdd,
  };
}

function loadSettingsFromStorage(): StoreSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_STORE_SETTINGS;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STORE_SETTINGS;
    return normalizeSettings(parsed as Partial<StoreSettings>);
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<StoreSettings>(() => loadSettingsFromStorage());

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === SETTINGS_STORAGE_KEY || event.key === null) {
        setSettings(loadSettingsFromStorage());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const updateSettings = useCallback((next: Partial<StoreSettings>) => {
    setSettings((prev) => {
      const merged = normalizeSettings({ ...prev, ...next });
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged));
      } catch {
        // Abaikan error quota / akses localStorage
      }
      return merged;
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_STORE_SETTINGS);
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        JSON.stringify(DEFAULT_STORE_SETTINGS),
      );
    } catch {
      // Abaikan error akses localStorage
    }
  }, []);

  const value = useMemo<SettingsContextValue>(
    () => ({ settings, updateSettings, resetSettings }),
    [settings, updateSettings, resetSettings],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings harus digunakan di dalam SettingsProvider');
  }
  return context;
}

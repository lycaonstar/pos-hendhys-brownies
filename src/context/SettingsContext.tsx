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
  DEFAULT_PAYMENT_METHODS_SETTINGS,
  DEFAULT_STORE_SETTINGS,
  SETTINGS_STORAGE_KEY,
  type PaymentMethodsSettings,
  type StoreSettings,
} from '../types/settings';

interface SettingsContextValue {
  settings: StoreSettings;
  updateSettings: (next: Partial<StoreSettings>) => void;
  resetSettings: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function normalizeBoundedNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizePaymentMethods(
  raw?: Partial<PaymentMethodsSettings>,
): PaymentMethodsSettings {
  const defaults = DEFAULT_PAYMENT_METHODS_SETTINGS;
  const cash = {
    enabled:
      typeof raw?.cash?.enabled === 'boolean' ? raw.cash.enabled : defaults.cash.enabled,
    label:
      typeof raw?.cash?.label === 'string' && raw.cash.label.trim()
        ? raw.cash.label.trim()
        : defaults.cash.label,
    note: typeof raw?.cash?.note === 'string' ? raw.cash.note : defaults.cash.note,
  };
  const qris = {
    enabled:
      typeof raw?.qris?.enabled === 'boolean' ? raw.qris.enabled : defaults.qris.enabled,
    label:
      typeof raw?.qris?.label === 'string' && raw.qris.label.trim()
        ? raw.qris.label.trim()
        : defaults.qris.label,
    merchantName:
      typeof raw?.qris?.merchantName === 'string'
        ? raw.qris.merchantName
        : defaults.qris.merchantName,
    note: typeof raw?.qris?.note === 'string' ? raw.qris.note : defaults.qris.note,
  };
  const card = {
    enabled:
      typeof raw?.card?.enabled === 'boolean' ? raw.card.enabled : defaults.card.enabled,
    label:
      typeof raw?.card?.label === 'string' && raw.card.label.trim()
        ? raw.card.label.trim()
        : defaults.card.label,
    bankInfo:
      typeof raw?.card?.bankInfo === 'string' ? raw.card.bankInfo : defaults.card.bankInfo,
    note: typeof raw?.card?.note === 'string' ? raw.card.note : defaults.card.note,
  };

  // Pastikan minimal 1 metode pembayaran selalu aktif
  if (!cash.enabled && !qris.enabled && !card.enabled) {
    cash.enabled = true;
  }

  return { cash, qris, card };
}

function normalizeSettings(raw: Partial<StoreSettings>): StoreSettings {
  return {
    storeName:
      typeof raw.storeName === 'string' && raw.storeName.trim()
        ? raw.storeName
        : DEFAULT_STORE_SETTINGS.storeName,
    storeAddress:
      typeof raw.storeAddress === 'string'
        ? raw.storeAddress
        : DEFAULT_STORE_SETTINGS.storeAddress,
    storePhone:
      typeof raw.storePhone === 'string'
        ? raw.storePhone
        : DEFAULT_STORE_SETTINGS.storePhone,
    receiptFooter:
      typeof raw.receiptFooter === 'string'
        ? raw.receiptFooter
        : DEFAULT_STORE_SETTINGS.receiptFooter,

    paperWidthMm:
      raw.paperWidthMm === 58
        ? 58
        : raw.paperWidthMm === 80
          ? 80
          : DEFAULT_STORE_SETTINGS.paperWidthMm,
    autoPrintReceipt:
      typeof raw.autoPrintReceipt === 'boolean'
        ? raw.autoPrintReceipt
        : DEFAULT_STORE_SETTINGS.autoPrintReceipt,
    showLogoOnReceipt:
      typeof raw.showLogoOnReceipt === 'boolean'
        ? raw.showLogoOnReceipt
        : DEFAULT_STORE_SETTINGS.showLogoOnReceipt,
    scannerAutoAdd:
      typeof raw.scannerAutoAdd === 'boolean'
        ? raw.scannerAutoAdd
        : DEFAULT_STORE_SETTINGS.scannerAutoAdd,

    taxEnabled:
      typeof raw.taxEnabled === 'boolean'
        ? raw.taxEnabled
        : DEFAULT_STORE_SETTINGS.taxEnabled,
    taxRate:
      raw.taxRate !== undefined
        ? normalizeBoundedNumber(raw.taxRate, DEFAULT_STORE_SETTINGS.taxRate, 0, 100)
        : DEFAULT_STORE_SETTINGS.taxRate,
    serviceChargeEnabled:
      typeof raw.serviceChargeEnabled === 'boolean'
        ? raw.serviceChargeEnabled
        : DEFAULT_STORE_SETTINGS.serviceChargeEnabled,
    serviceChargeRate:
      raw.serviceChargeRate !== undefined
        ? normalizeBoundedNumber(
            raw.serviceChargeRate,
            DEFAULT_STORE_SETTINGS.serviceChargeRate,
            0,
            100,
          )
        : DEFAULT_STORE_SETTINGS.serviceChargeRate,

    qrisImageUrl:
      typeof raw.qrisImageUrl === 'string'
        ? raw.qrisImageUrl
        : DEFAULT_STORE_SETTINGS.qrisImageUrl,
    qrisFileName:
      typeof raw.qrisFileName === 'string'
        ? raw.qrisFileName
        : DEFAULT_STORE_SETTINGS.qrisFileName,
    paymentMethods: normalizePaymentMethods(raw.paymentMethods),

    lowStockAlertEnabled:
      typeof raw.lowStockAlertEnabled === 'boolean'
        ? raw.lowStockAlertEnabled
        : DEFAULT_STORE_SETTINGS.lowStockAlertEnabled,
    expiryAlertEnabled:
      typeof raw.expiryAlertEnabled === 'boolean'
        ? raw.expiryAlertEnabled
        : DEFAULT_STORE_SETTINGS.expiryAlertEnabled,
    expiryWarningDays:
      raw.expiryWarningDays !== undefined
        ? Math.round(
            normalizeBoundedNumber(
              raw.expiryWarningDays,
              DEFAULT_STORE_SETTINGS.expiryWarningDays,
              1,
              90,
            ),
          )
        : DEFAULT_STORE_SETTINGS.expiryWarningDays,
    requireSupervisorPinForVoid:
      typeof raw.requireSupervisorPinForVoid === 'boolean'
        ? raw.requireSupervisorPinForVoid
        : DEFAULT_STORE_SETTINGS.requireSupervisorPinForVoid,
    requireSupervisorPinForDiscount:
      typeof raw.requireSupervisorPinForDiscount === 'boolean'
        ? raw.requireSupervisorPinForDiscount
        : DEFAULT_STORE_SETTINGS.requireSupervisorPinForDiscount,
    supervisorAutoLockMinutes:
      raw.supervisorAutoLockMinutes !== undefined
        ? Math.round(
            normalizeBoundedNumber(
              raw.supervisorAutoLockMinutes,
              DEFAULT_STORE_SETTINGS.supervisorAutoLockMinutes,
              1,
              60,
            ),
          )
        : DEFAULT_STORE_SETTINGS.supervisorAutoLockMinutes,
  };
}

export function loadSettingsFromStorage(): StoreSettings {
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

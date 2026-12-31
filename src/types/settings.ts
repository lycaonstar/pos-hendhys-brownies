import {
  QRIS_IMAGE_URL,
  RECEIPT_FOOTER,
  RECEIPT_PAPER_WIDTH_MM,
  STORE_ADDRESS,
  STORE_NAME,
  STORE_PHONE,
} from '../config/storeConfig';

export type PaperWidthMm = 58 | 80;

export interface PaymentMethodSettingsItem {
  enabled: boolean;
  label: string;
  note: string;
}

export interface QrisPaymentSettingsItem extends PaymentMethodSettingsItem {
  merchantName: string;
}

export interface CardPaymentSettingsItem extends PaymentMethodSettingsItem {
  bankInfo: string;
}

export interface PaymentMethodsSettings {
  cash: PaymentMethodSettingsItem;
  qris: QrisPaymentSettingsItem;
  card: CardPaymentSettingsItem;
}

export interface StoreSettings {
  // Profil Toko
  storeName: string;
  storeAddress: string;
  storePhone: string;
  receiptFooter: string;

  // Printer & Struk
  paperWidthMm: PaperWidthMm;
  autoPrintReceipt: boolean;
  showLogoOnReceipt: boolean;
  scannerAutoAdd: boolean;

  // Pajak & Biaya
  taxEnabled: boolean;
  taxRate: number;
  serviceChargeEnabled: boolean;
  serviceChargeRate: number;

  // Metode Pembayaran & QRIS
  qrisImageUrl: string;
  qrisFileName: string;
  paymentMethods: PaymentMethodsSettings;

  // Notifikasi & Keamanan
  lowStockAlertEnabled: boolean;
  expiryAlertEnabled: boolean;
  expiryWarningDays: number;
  requireSupervisorPinForVoid: boolean;
  requireSupervisorPinForDiscount: boolean;
  supervisorAutoLockMinutes: number;
}

export const SETTINGS_STORAGE_KEY = 'hb_store_settings';

export const DEFAULT_PAYMENT_METHODS_SETTINGS: PaymentMethodsSettings = {
  cash: {
    enabled: true,
    label: 'Tunai',
    note: '',
  },
  qris: {
    enabled: true,
    label: 'QRIS',
    merchantName: STORE_NAME,
    note: 'Pastikan pembayaran dari pelanggan sudah masuk sebelum menyelesaikan transaksi.',
  },
  card: {
    enabled: true,
    label: 'Kartu / EDC',
    bankInfo: '',
    note: '',
  },
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: STORE_NAME,
  storeAddress: STORE_ADDRESS,
  storePhone: STORE_PHONE,
  receiptFooter: RECEIPT_FOOTER,

  paperWidthMm: RECEIPT_PAPER_WIDTH_MM,
  autoPrintReceipt: false,
  showLogoOnReceipt: true,
  scannerAutoAdd: true,

  taxEnabled: true,
  taxRate: 11,
  serviceChargeEnabled: false,
  serviceChargeRate: 0,

  qrisImageUrl: QRIS_IMAGE_URL,
  qrisFileName: '',
  paymentMethods: DEFAULT_PAYMENT_METHODS_SETTINGS,

  lowStockAlertEnabled: true,
  expiryAlertEnabled: true,
  expiryWarningDays: 15,
  requireSupervisorPinForVoid: true,
  requireSupervisorPinForDiscount: true,
  supervisorAutoLockMinutes: 5,
};

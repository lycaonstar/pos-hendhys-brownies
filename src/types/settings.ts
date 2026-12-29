import {
  QRIS_IMAGE_URL,
  RECEIPT_FOOTER,
  RECEIPT_PAPER_WIDTH_MM,
  STORE_ADDRESS,
} from '../config/storeConfig';

export type PaperWidthMm = 58 | 80;

export interface StoreSettings {
  paperWidthMm: PaperWidthMm;
  autoPrintReceipt: boolean;
  showLogoOnReceipt: boolean;
  storeAddress: string;
  receiptFooter: string;
  taxEnabled: boolean;
  taxRate: number;
  qrisImageUrl: string;
  qrisFileName: string;
  scannerAutoAdd: boolean;
}

export const SETTINGS_STORAGE_KEY = 'hb_store_settings';

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  paperWidthMm: RECEIPT_PAPER_WIDTH_MM,
  autoPrintReceipt: false,
  showLogoOnReceipt: true,
  storeAddress: STORE_ADDRESS,
  receiptFooter: RECEIPT_FOOTER,
  taxEnabled: true,
  taxRate: 11,
  qrisImageUrl: QRIS_IMAGE_URL,
  qrisFileName: '',
  scannerAutoAdd: true,
};

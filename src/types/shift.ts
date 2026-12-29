export type ShiftName = 'Shift Pagi' | 'Shift Sore' | 'Shift Malam';
export type ShiftStatus = 'open' | 'closed';

export const SHIFT_HISTORY_STORAGE_KEY = 'hb_shift_history';

export interface ShiftCloseSummary {
  paidOrdersCount: number;
  voidedOrdersCount?: number;
  voidedTotal?: number;
  itemsSoldCount: number;
  heldOrdersCount: number;
  cashTotal: number;
  qrisTotal: number;
  edcTotal: number;
  grossSales: number;
  totalDiscount: number;
  totalTax: number;
  netSales: number;
  subtotal?: number;
  discount?: number;
  tax?: number;
  totalSales?: number;
  grossProfit?: number;
  hasAllCostPrices?: boolean;
}

export interface ShiftRecord {
  id: string;
  cashierId: string;
  cashierName: string;
  shiftName: ShiftName;
  openingCash: number;
  cashSales: number;
  note: string;
  openedAt: string;
  status: ShiftStatus;
  closedAt?: string;
  actualCash?: number;
  expectedCash?: number;
  cashDifference?: number;
  summary?: ShiftCloseSummary;
}

export interface OpenShiftInput {
  cashierId: string;
  cashierName: string;
  shiftName: ShiftName;
  openingCash: number;
  note?: string;
}

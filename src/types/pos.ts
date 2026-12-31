export type ProductCategory =
  | 'Brownies'
  | 'Frozen Food'
  | 'Bahan Makanan'
  | 'Burger & Kebab'
  | 'Minuman';

export type CategoryFilter = 'Semua' | ProductCategory;

export type OrderType = 'Bawa Pulang' | 'Makan di Tempat' | 'Delivery';

export type PaymentMethod = 'Tunai' | 'QRIS' | 'Kartu/EDC';

export type RestockType = 'box' | 'karung' | 'pcs';

export interface VariantOption {
  id: string;
  label: string;
  priceDelta: number;
}

export interface VariantGroup {
  id: string;
  title: string;
  required: boolean;
  maxSelect?: number;
  defaultOptionId?: string;
  options: VariantOption[];
}

export interface SelectedVariant {
  groupId: string;
  groupTitle: string;
  optionId: string;
  label: string;
  priceDelta: number;
}

export interface RecipeItem {
  ingredientId: string;
  qty: number;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: ProductCategory;
  tagLabel: string;
  price: number;
  costPrice?: number;
  unit: string;
  stock: number;
  minStock: number;
  isBestSeller?: boolean;
  expiredAt?: string;
  imageUrl?: string;
  variantGroups?: VariantGroup[];
  isActive?: boolean;
  restockType?: RestockType;
  labelStatus?: 'unprinted' | 'printed';
  lastLabelPrintedAt?: string;
  lastLabelPrintedQty?: number;
  productType?: 'retail' | 'cafe';
  recipe?: RecipeItem[];
}

export interface CartItem {
  cartKey: string;
  product: Product;
  qty: number;
  unitPrice: number;
  selectedVariants?: SelectedVariant[];
  variantSummary?: string;
  itemNote?: string;
  isVoided?: boolean;
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
}

export interface HeldOrderItem {
  productId: string;
  sku: string;
  name: string;
  price: number;
  costPrice?: number;
  unit: string;
  qty: number;
  subtotal: number;
  cartKey?: string;
  unitPrice?: number;
  selectedVariants?: SelectedVariant[];
  variantSummary?: string;
  itemNote?: string;
  isVoided?: boolean;
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
}

export interface CompletedOrder {
  id: string;
  invoice: string;
  status: 'paid' | 'voided';
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  items: HeldOrderItem[];
  subtotal: number;
  discount: number;
  serviceCharge?: number;
  tax: number;
  total: number;
  paidAmount?: number;
  changeAmount?: number;
  referenceNo?: string;
  note?: string;
  cashierName: string;
  createdAt: string;
  paidAt?: string;
  shiftId?: string;
  voidReason?: string;
  voidedAt?: string;
  voidedBy?: string;
}

export interface HeldOrder {
  id: string;
  invoice: string;
  status: 'held';
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  items: HeldOrderItem[];
  subtotal: number;
  discount: number;
  serviceCharge?: number;
  tax: number;
  total: number;
  note: string;
  cashierName: string;
  createdAt: string;
}

export const TAX_ENABLED = true;
export const TAX_RATE = 0.11;
export const HELD_ORDERS_STORAGE_KEY = 'hb_held_orders';
export const COMPLETED_ORDERS_STORAGE_KEY = 'hb_completed_orders';
export const INITIAL_INVOICE_NUMBER = 428;

export const CATEGORY_FILTERS: readonly CategoryFilter[] = [
  'Semua',
  'Brownies',
  'Frozen Food',
  'Bahan Makanan',
  'Burger & Kebab',
  'Minuman',
];

export const ORDER_TYPES: readonly OrderType[] = [
  'Bawa Pulang',
  'Makan di Tempat',
  'Delivery',
];

export const PAYMENT_METHODS: readonly PaymentMethod[] = ['Tunai', 'QRIS', 'Kartu/EDC'];

export const CATEGORY_TAG_STYLES: Record<ProductCategory, string> = {
  Brownies: 'bg-[#EDE9FE] text-[#7C3AED]',
  'Frozen Food': 'bg-[#E0F2FE] text-[#0EA5E9]',
  'Bahan Makanan': 'bg-[#D1FAE5] text-[#10B981]',
  'Burger & Kebab': 'bg-[#FEF3C7] text-[#D97706]',
  Minuman: 'bg-[#F3E8FF] text-[#6D28D9]',
};

export const CATEGORY_PLACEHOLDER_STYLES: Record<
  ProductCategory,
  { bg: string; iconColor: string }
> = {
  Brownies: { bg: 'bg-[#F3EFFE]', iconColor: 'text-[#7C3AED]' },
  'Frozen Food': { bg: 'bg-[#EBF7FE]', iconColor: 'text-[#0EA5E9]' },
  'Bahan Makanan': { bg: 'bg-[#E8FBF3]', iconColor: 'text-[#10B981]' },
  'Burger & Kebab': { bg: 'bg-[#FEF8E7]', iconColor: 'text-[#D97706]' },
  Minuman: { bg: 'bg-[#F3E8FF]', iconColor: 'text-[#6D28D9]' },
};

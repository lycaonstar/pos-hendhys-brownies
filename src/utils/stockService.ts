import type { Product, RestockType, VariantGroup } from '../types/pos';

// TODO (Backend): migrasi ke tabel products & stock_batches (FEFO) di PostgreSQL
export const PRODUCTS_STORAGE_KEY = 'hb_products';
export const STOCK_MUTATIONS_STORAGE_KEY = 'hb_stock_mutations';

export type StockMutationType = 'in' | 'sale' | 'void_return' | 'opname';
export type StockStatus = 'out' | 'expired' | 'expiring' | 'low' | 'safe';
export type PackSizeGrams = 250 | 500 | 1000;

export interface KarungSplitItem {
  sizeGrams: PackSizeGrams;
  qtyPcs: number;
  targetProductId: string | '__auto__';
  costPricePerPcs?: number;
}

export interface RecordKarungSplitInput {
  baseProductId: string;
  karungQty: number;
  weightPerKarungKg: number;
  totalGrams: number;
  remainingGrams: number;
  splits: KarungSplitItem[];
  expiredAt?: string;
  batchCode?: string;
  note?: string;
  actorName: string;
}

export function stripWeightSuffix(name: string): string {
  return name
    .replace(/\b(?:250|500|1000)\s*(?:gram|gr|g)\b/gi, '')
    .replace(/\b1\s*(?:kilo|kg)\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export interface StockMutation {
  id: string;
  productId: string;
  productName: string;
  unit: string;
  type: StockMutationType;
  qtyChange: number;
  stockAfter: number;
  entryQty?: number;
  entryUnit?: string;
  batchCode?: string;
  expiredAt?: string;
  costPrice?: number;
  note?: string;
  actorName: string;
  createdAt: string;
}

export interface RecordStockInInput {
  productId: string;
  qty: number;
  expiredAt?: string;
  batchCode?: string;
  costPrice?: number;
  note?: string;
  entryQty?: number;
  entryUnit?: string;
  actorName: string;
  labelStatus?: 'unprinted' | 'printed';
}

export interface StockItemInput {
  productId: string;
  qty: number;
}

export function isCafeMenuProduct(product: Product): boolean {
  return (
    product.productType === 'cafe' ||
    (Array.isArray(product.recipe) && product.recipe.length > 0)
  );
}

export function saveProducts(products: Product[]): void {
  try {
    window.localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
  } catch {
    // Abaikan error akses localStorage
  }
}

export function getProducts(): Product[] {
  try {
    const raw = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (raw === null) {
      saveProducts([]);
      return [];
    }
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return (parsed as Product[]).map((product) => ({
        ...product,
        unit: isCafeMenuProduct(product) ? 'porsi' : 'pcs',
      }));
    }
  } catch {
    // Abaikan error parse dan kembalikan array kosong
  }

  saveProducts([]);
  return [];
}

export interface CreateProductPayload {
  name: string;
  category: string;
  sku: string;
  costPrice?: number;
  price: number;
  minStock: number;
  stock?: number;
  imageUrl?: string;
  variantGroups?: VariantGroup[];
  isActive?: boolean;
  restockType?: RestockType;
  labelStatus?: 'unprinted' | 'printed';
}

export interface UpdateProductPayload {
  name: string;
  category: string;
  sku: string;
  costPrice?: number;
  price: number;
  minStock: number;
  imageUrl?: string;
  variantGroups?: VariantGroup[];
  isActive?: boolean;
  restockType?: RestockType;
}

export function createProduct(payload: CreateProductPayload): Product[] {
  const products = getProducts();
  const trimmedCategory = payload.category.trim();
  const newProduct: Product = {
    id: 'prod-' + Date.now(),
    sku: payload.sku.trim(),
    name: payload.name.trim(),
    category: trimmedCategory as Product['category'],
    tagLabel: trimmedCategory,
    price: Math.max(0, Math.round(payload.price || 0)),
    costPrice:
      typeof payload.costPrice === 'number' && payload.costPrice > 0
        ? Math.round(payload.costPrice)
        : undefined,
    unit: 'pcs',
    stock: Math.max(0, Math.floor(payload.stock ?? 0)),
    minStock: Math.max(0, Math.floor(payload.minStock ?? 5)),
    imageUrl: payload.imageUrl?.trim() || undefined,
    variantGroups:
      payload.variantGroups && payload.variantGroups.length > 0
        ? payload.variantGroups
        : undefined,
    isActive: payload.isActive ?? true,
    restockType: payload.restockType ?? 'box',
    ...(payload.labelStatus ? { labelStatus: payload.labelStatus } : {}),
  };

  const nextProducts = [newProduct, ...products];
  saveProducts(nextProducts);
  return nextProducts;
}

export function updateProduct(id: string, payload: UpdateProductPayload): Product[] {
  const products = getProducts();
  const trimmedCategory = payload.category.trim();
  const nextProducts = products.map((product) => {
    if (product.id !== id) return product;
    return {
      ...product,
      id: product.id,
      unit: 'pcs',
      stock: product.stock,
      sku: payload.sku.trim(),
      name: payload.name.trim(),
      category: trimmedCategory as Product['category'],
      tagLabel: trimmedCategory,
      price: Math.max(0, Math.round(payload.price || 0)),
      costPrice:
        typeof payload.costPrice === 'number' && payload.costPrice > 0
          ? Math.round(payload.costPrice)
          : undefined,
      minStock: Math.max(0, Math.floor(payload.minStock ?? 5)),
      imageUrl: payload.imageUrl?.trim() || undefined,
      variantGroups:
        payload.variantGroups && payload.variantGroups.length > 0
          ? payload.variantGroups
          : undefined,
      isActive: payload.isActive ?? product.isActive ?? true,
      restockType: payload.restockType ?? product.restockType ?? 'box',
    };
  });

  saveProducts(nextProducts);
  return nextProducts;
}

export function toggleProductActive(productId: string): Product[] {
  const products = getProducts();
  const nextProducts = products.map((product) =>
    product.id === productId
      ? { ...product, isActive: !(product.isActive !== false) }
      : product,
  );
  saveProducts(nextProducts);
  return nextProducts;
}

export function deleteProduct(productId: string): Product[] {
  const products = getProducts();
  const nextProducts = products.filter((product) => product.id !== productId);
  saveProducts(nextProducts);
  return nextProducts;
}

export function clearAllProducts(): Product[] {
  saveProducts([]);
  return [];
}

export function renameProductCategory(oldName: string, newName: string): Product[] {
  const normalizedOld = oldName.trim().toLowerCase();
  const trimmedNew = newName.trim();
  const products = getProducts();
  if (!normalizedOld || !trimmedNew) return products;

  let changed = false;
  const nextProducts = products.map((product) => {
    if (product.category.trim().toLowerCase() !== normalizedOld) {
      return product;
    }
    changed = true;
    return {
      ...product,
      category: trimmedNew as Product['category'],
      tagLabel: trimmedNew,
    };
  });

  if (changed) {
    saveProducts(nextProducts);
  }
  return nextProducts;
}

function saveStockMutations(mutations: StockMutation[]): void {
  try {
    window.localStorage.setItem(STOCK_MUTATIONS_STORAGE_KEY, JSON.stringify(mutations));
  } catch {
    // Abaikan error akses localStorage
  }
}

export function getStockMutations(): StockMutation[] {
  try {
    const raw = window.localStorage.getItem(STOCK_MUTATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as StockMutation[])
      .filter((item): item is StockMutation => Boolean(item && typeof item === 'object' && item.id))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch {
    return [];
  }
}

export const EXPIRY_WARNING_DAYS = 15;
export const EXPIRY_CRITICAL_DAYS = 3;

export type ExpiryTier = 'expired' | 'critical' | 'warning';

export function getDaysUntilExpiry(expiredAt?: string): number | null {
  if (!expiredAt) return null;
  const trimmed = expiredAt.trim();
  if (!trimmed) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  let target: Date;
  if (match) {
    target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  } else {
    target = new Date(trimmed);
    target.setHours(0, 0, 0, 0);
  }

  if (Number.isNaN(target.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getExpiryTier(expiredAt?: string, stock?: number): ExpiryTier | null {
  if (stock !== undefined && stock <= 0) return null;
  const days = getDaysUntilExpiry(expiredAt);
  if (days === null) return null;
  if (days <= 0) return 'expired';
  if (days <= EXPIRY_CRITICAL_DAYS) return 'critical';
  if (days <= EXPIRY_WARNING_DAYS) return 'warning';
  return null;
}

export function getStockStatus(product: Product): StockStatus {
  if (product.stock <= 0) return 'out';
  const days = getDaysUntilExpiry(product.expiredAt);
  if (days !== null && days <= 0) return 'expired';
  if (days !== null && days <= EXPIRY_WARNING_DAYS) return 'expiring';
  if (product.stock <= product.minStock) return 'low';
  return 'safe';
}

function generateMutationId(): string {
  return `mut-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function isSkuDuplicate(sku: string, excludeProductId?: string): boolean {
  const normalized = sku.trim().toUpperCase();
  if (!normalized) return false;
  const products = getProducts();
  return products.some(
    (product) =>
      product.id !== excludeProductId &&
      (product.sku ?? '').trim().toUpperCase() === normalized,
  );
}

export function markProductsLabelPrinted(
  entries: Array<{ productId: string; qty: number }>,
): Product[] {
  const products = getProducts();
  if (entries.length === 0) return products;

  const qtyByProductId = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.productId) continue;
    const safeQty = Math.max(1, Math.floor(Number(entry.qty) || 0));
    qtyByProductId.set(entry.productId, safeQty);
  }

  if (qtyByProductId.size === 0) return products;

  const nowIso = new Date().toISOString();
  let changed = false;
  const nextProducts = products.map((product) => {
    const printedQty = qtyByProductId.get(product.id);
    if (printedQty === undefined) return product;
    changed = true;
    return {
      ...product,
      labelStatus: 'printed' as const,
      lastLabelPrintedAt: nowIso,
      lastLabelPrintedQty: printedQty,
    };
  });

  if (changed) {
    saveProducts(nextProducts);
  }
  return nextProducts;
}

export function recordStockIn({
  productId,
  qty,
  expiredAt,
  batchCode,
  costPrice,
  note,
  entryQty,
  entryUnit,
  actorName,
  labelStatus,
}: RecordStockInInput): { products: Product[]; mutation: StockMutation } {
  const safeQty = Math.round(Number(qty) * 100) / 100;
  if (!Number.isFinite(safeQty) || safeQty <= 0) {
    throw new Error('Jumlah stok masuk harus lebih dari 0.');
  }

  const products = getProducts();
  const targetIndex = products.findIndex((p) => p.id === productId);
  if (targetIndex === -1) {
    throw new Error('Produk tidak ditemukan.');
  }

  const target = products[targetIndex];
  const oldStock = target.stock;
  const newStock = Math.round((Math.max(0, oldStock) + safeQty) * 100) / 100;
  const trimmedExpiredAt = expiredAt?.trim() || undefined;
  const trimmedBatchCode = batchCode?.trim() || undefined;
  const trimmedNote = note?.trim() || undefined;
  const trimmedEntryUnit = entryUnit?.trim() || undefined;
  const validEntryQty =
    typeof entryQty === 'number' && Number.isFinite(entryQty) && entryQty > 0
      ? Math.round(entryQty * 100) / 100
      : undefined;
  const validCostPrice =
    typeof costPrice === 'number' && Number.isFinite(costPrice) && costPrice > 0
      ? Math.round(costPrice)
      : undefined;

  let nextExpiredAt = target.expiredAt;
  if (trimmedExpiredAt) {
    const newDays = getDaysUntilExpiry(trimmedExpiredAt);
    const currentDays = getDaysUntilExpiry(target.expiredAt);
    const shouldReplace =
      oldStock <= 0 ||
      !target.expiredAt ||
      (newDays !== null && currentDays !== null && newDays < currentDays) ||
      (newDays !== null && currentDays === null);
    if (shouldReplace) {
      nextExpiredAt = trimmedExpiredAt;
    }
  }

  const updatedProduct: Product = {
    ...target,
    unit: 'pcs',
    stock: newStock,
    ...(validCostPrice !== undefined ? { costPrice: validCostPrice } : {}),
    ...(nextExpiredAt ? { expiredAt: nextExpiredAt } : {}),
    ...(labelStatus ? { labelStatus } : {}),
  };

  const nextProducts = products.map((product, idx) =>
    idx === targetIndex ? updatedProduct : product,
  );
  saveProducts(nextProducts);

  const mutation: StockMutation = {
    id: generateMutationId(),
    productId: updatedProduct.id,
    productName: updatedProduct.name,
    unit: updatedProduct.unit,
    type: 'in',
    qtyChange: safeQty,
    stockAfter: newStock,
    ...(validEntryQty !== undefined ? { entryQty: validEntryQty } : {}),
    ...(trimmedEntryUnit ? { entryUnit: trimmedEntryUnit } : {}),
    ...(trimmedBatchCode ? { batchCode: trimmedBatchCode } : {}),
    ...(trimmedExpiredAt ? { expiredAt: trimmedExpiredAt } : {}),
    ...(validCostPrice !== undefined ? { costPrice: validCostPrice } : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    actorName: actorName.trim() || 'Supervisor',
    createdAt: new Date().toISOString(),
  };

  const existingMutations = getStockMutations();
  saveStockMutations([mutation, ...existingMutations]);

  return { products: nextProducts, mutation };
}

export function recordKarungSplit(input: RecordKarungSplitInput): {
  products: Product[];
  createdNames: string[];
  totalPcs: number;
  summaryText: string;
} {
  const products = getProducts();
  const baseProduct = products.find((p) => p.id === input.baseProductId);
  if (!baseProduct) {
    throw new Error('Produk asal tidak ditemukan.');
  }

  const activeSplits = input.splits.filter(
    (item) => Number.isFinite(item.qtyPcs) && item.qtyPcs > 0,
  );
  if (activeSplits.length === 0) {
    throw new Error('Masukkan minimal 1 ukuran kemasan hasil repack.');
  }

  const baseName = stripWeightSuffix(baseProduct.name) || baseProduct.name;
  const createdNames: string[] = [];
  const summaryParts: string[] = [];
  const newMutations: StockMutation[] = [];
  let totalPcs = 0;

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const trimmedExpiredAt = input.expiredAt?.trim() || undefined;
  const trimmedBatchCode = input.batchCode?.trim() || undefined;
  const trimmedNote = input.note?.trim() || undefined;
  const safeActor = input.actorName.trim() || 'Supervisor';
  const safeKarungQty = Math.round(input.karungQty * 100) / 100;
  const totalKg = Math.round((input.totalGrams / 1000) * 1000) / 1000;
  const usedSkus = new Set(products.map((p) => p.sku.toLowerCase()));

  const generateUniqueSku = (sizeGrams: PackSizeGrams): string => {
    const baseSku = `${baseProduct.sku || 'SKU'}-${sizeGrams}`;
    if (!usedSkus.has(baseSku.toLowerCase())) {
      usedSkus.add(baseSku.toLowerCase());
      return baseSku;
    }
    let counter = 2;
    while (usedSkus.has(`${baseSku}-${counter}`.toLowerCase())) {
      counter += 1;
    }
    const uniqueSku = `${baseSku}-${counter}`;
    usedSkus.add(uniqueSku.toLowerCase());
    return uniqueSku;
  };

  for (const item of activeSplits) {
    const qtyPcs = Math.round(item.qtyPcs * 100) / 100;
    const sizeLabel = item.sizeGrams === 1000 ? '1kg' : `${item.sizeGrams}g`;
    const validCostPrice =
      typeof item.costPricePerPcs === 'number' &&
      Number.isFinite(item.costPricePerPcs) &&
      item.costPricePerPcs > 0
        ? Math.round(item.costPricePerPcs)
        : undefined;

    let targetProduct: Product;
    if (item.targetProductId === '__auto__') {
      const { variantGroups: _removedVariants, ...baseWithoutVariants } = baseProduct;
      void _removedVariants;
      const newProduct: Product = {
        ...baseWithoutVariants,
        id: `prod-${nowMs}-${item.sizeGrams}`,
        sku: generateUniqueSku(item.sizeGrams),
        name: `${baseName} ${sizeLabel}`,
        unit: 'pcs',
        stock: qtyPcs,
        costPrice: validCostPrice ?? 0,
        price: 0,
        expiredAt: trimmedExpiredAt,
      };
      products.push(newProduct);
      createdNames.push(newProduct.name);
      targetProduct = newProduct;
    } else {
      const targetIndex = products.findIndex((p) => p.id === item.targetProductId);
      if (targetIndex === -1) {
        throw new Error('Produk tujuan repack tidak ditemukan.');
      }
      const target = products[targetIndex];
      const oldStock = target.stock;
      const newStock = Math.round((Math.max(0, oldStock) + qtyPcs) * 100) / 100;

      let nextExpiredAt = target.expiredAt;
      if (trimmedExpiredAt) {
        const newDays = getDaysUntilExpiry(trimmedExpiredAt);
        const currentDays = getDaysUntilExpiry(target.expiredAt);
        const shouldReplace =
          oldStock <= 0 ||
          !target.expiredAt ||
          (newDays !== null && currentDays !== null && newDays < currentDays) ||
          (newDays !== null && currentDays === null);
        if (shouldReplace) {
          nextExpiredAt = trimmedExpiredAt;
        }
      }

      const updatedTarget: Product = {
        ...target,
        unit: 'pcs',
        stock: newStock,
        ...(validCostPrice !== undefined ? { costPrice: validCostPrice } : {}),
        ...(nextExpiredAt ? { expiredAt: nextExpiredAt } : {}),
      };
      products[targetIndex] = updatedTarget;
      targetProduct = updatedTarget;
    }

    const noteParts = [
      `Repack ${safeKarungQty} karung (${totalKg} kg) → ${sizeLabel}: ${qtyPcs} pcs`,
    ];
    if (input.remainingGrams > 0) {
      noteParts.push(`Sisa curah: ${Math.round(input.remainingGrams)}g`);
    }
    if (trimmedNote) {
      noteParts.push(trimmedNote);
    }

    newMutations.push({
      id: `${generateMutationId()}-${item.sizeGrams}`,
      productId: targetProduct.id,
      productName: targetProduct.name,
      unit: 'pcs',
      type: 'in',
      qtyChange: qtyPcs,
      stockAfter: targetProduct.stock,
      entryQty: safeKarungQty,
      entryUnit: 'karung',
      ...(trimmedBatchCode ? { batchCode: trimmedBatchCode } : {}),
      ...(trimmedExpiredAt ? { expiredAt: trimmedExpiredAt } : {}),
      ...(validCostPrice !== undefined ? { costPrice: validCostPrice } : {}),
      note: noteParts.join(' • '),
      actorName: safeActor,
      createdAt: nowIso,
    });

    totalPcs = Math.round((totalPcs + qtyPcs) * 100) / 100;
    summaryParts.push(`${qtyPcs}×${sizeLabel}`);
  }

  saveProducts(products);
  const existingMutations = getStockMutations();
  saveStockMutations([...newMutations, ...existingMutations]);

  return {
    products,
    createdNames,
    totalPcs,
    summaryText: summaryParts.join(', '),
  };
}

function aggregateItems(items: StockItemInput[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of items) {
    if (!item.productId) continue;
    const qty = Number(item.qty) || 0;
    if (qty <= 0) continue;
    map.set(item.productId, (map.get(item.productId) ?? 0) + qty);
  }
  return map;
}

export function deductStockForSale(
  items: StockItemInput[],
  orderLabel: string,
  actorName: string,
): Product[] {
  const aggregated = aggregateItems(items);
  const products = getProducts();
  if (aggregated.size === 0) return products;

  const nowIso = new Date().toISOString();
  const safeActor = actorName.trim() || 'Kasir';
  const newMutations: StockMutation[] = [];

  const nextProducts = products.map((product) => {
    if (isCafeMenuProduct(product)) return product;
    const totalQty = aggregated.get(product.id);
    if (!totalQty) return product;
    const stockAfter = Math.max(0, product.stock - totalQty);
    newMutations.push({
      id: generateMutationId(),
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      type: 'sale',
      qtyChange: -totalQty,
      stockAfter,
      note: orderLabel,
      actorName: safeActor,
      createdAt: nowIso,
    });
    return { ...product, stock: stockAfter };
  });

  if (newMutations.length > 0) {
    saveProducts(nextProducts);
    const existingMutations = getStockMutations();
    saveStockMutations([...newMutations, ...existingMutations]);
  }

  return nextProducts;
}

export interface StockOpnameEntry {
  productId: string;
  actualStock: number;
  itemNote?: string;
}

export interface StockOpnameResult {
  products: Product[];
  mutations: StockMutation[];
  adjustedCount: number;
  totalDiffValue: number;
}

export function recordStockOpname(
  entries: StockOpnameEntry[],
  actorName: string,
  generalNote?: string,
): StockOpnameResult {
  const products = getProducts();
  const entryMap = new Map<string, StockOpnameEntry>();
  for (const entry of entries) {
    if (!entry.productId) continue;
    const cleanActual = Math.max(0, Math.round(Number(entry.actualStock) * 100) / 100);
    if (!Number.isFinite(cleanActual)) continue;
    entryMap.set(entry.productId, { ...entry, actualStock: cleanActual });
  }

  const nowIso = new Date().toISOString();
  const newMutations: StockMutation[] = [];
  let totalDiffValue = 0;

  const nextProducts = products.map((product) => {
    const entry = entryMap.get(product.id);
    if (!entry) return product;

    const systemStock = Math.round(Math.max(0, product.stock) * 100) / 100;
    const diff = Math.round((entry.actualStock - systemStock) * 100) / 100;
    if (diff === 0) return product;

    const unitCost = product.costPrice ?? 0;
    totalDiffValue += Math.round(diff * unitCost);

    const noteParts = [
      `Stok Opname (Sistem ${systemStock} -> Fisik ${entry.actualStock})`,
      entry.itemNote?.trim() || '',
      generalNote?.trim() || '',
    ].filter(Boolean);

    newMutations.push({
      id: generateMutationId(),
      productId: product.id,
      productName: product.name,
      unit: product.unit || 'pcs',
      type: 'opname',
      qtyChange: diff,
      stockAfter: entry.actualStock,
      ...(unitCost > 0 ? { costPrice: unitCost } : {}),
      note: noteParts.join(' • '),
      actorName: actorName.trim() || 'Kasir',
      createdAt: nowIso,
    });

    return {
      ...product,
      stock: entry.actualStock,
    };
  });

  if (newMutations.length > 0) {
    saveProducts(nextProducts);
    const existingMutations = getStockMutations();
    saveStockMutations([...newMutations, ...existingMutations]);
  }

  return {
    products: nextProducts,
    mutations: newMutations,
    adjustedCount: newMutations.length,
    totalDiffValue,
  };
}

export function restoreStockForVoid(
  items: StockItemInput[],
  orderLabel: string,
  actorName: string,
): Product[] {
  const aggregated = aggregateItems(items);
  const products = getProducts();
  if (aggregated.size === 0) return products;

  const nowIso = new Date().toISOString();
  const safeActor = actorName.trim() || 'Supervisor';
  const newMutations: StockMutation[] = [];

  const nextProducts = products.map((product) => {
    if (isCafeMenuProduct(product)) return product;
    const totalQty = aggregated.get(product.id);
    if (!totalQty) return product;
    const stockAfter = Math.max(0, product.stock) + totalQty;
    newMutations.push({
      id: generateMutationId(),
      productId: product.id,
      productName: product.name,
      unit: product.unit,
      type: 'void_return',
      qtyChange: totalQty,
      stockAfter,
      note: `Void ${orderLabel}`,
      actorName: safeActor,
      createdAt: nowIso,
    });
    return { ...product, stock: stockAfter };
  });

  if (newMutations.length > 0) {
    saveProducts(nextProducts);
    const existingMutations = getStockMutations();
    saveStockMutations([...newMutations, ...existingMutations]);
  }

  return nextProducts;
}

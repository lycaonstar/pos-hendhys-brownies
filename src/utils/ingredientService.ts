import type { RecipeItem } from '../types/pos';
import { getDaysUntilExpiry, getExpiryTier } from './stockService';

// TODO (Backend): migrasi ke tabel ingredients & ingredient_mutations di PostgreSQL
export const INGREDIENTS_STORAGE_KEY = 'hb_ingredients';
export const INGREDIENT_MUTATIONS_STORAGE_KEY = 'hb_ingredient_mutations';

export type IngredientUnit = 'gram' | 'ml' | 'pcs';

export type IngredientGroup =
  | 'Daging & Telur'
  | 'Roti & Sayur'
  | 'Saus & Bumbu'
  | 'Bahan Minuman'
  | 'Kemasan / Lainnya';

export type IngredientMutationType = 'in' | 'usage' | 'waste' | 'opname';

export interface Ingredient {
  id: string;
  name: string;
  group: IngredientGroup;
  unit: IngredientUnit;
  stock: number;
  minStock: number;
  expiredAt?: string;
  unitCost?: number;
  lastRestockedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IngredientMutation {
  id: string;
  ingredientId: string;
  ingredientName: string;
  unit: IngredientUnit;
  type: IngredientMutationType;
  qtyChange: number;
  stockAfter: number;
  totalCost?: number;
  unitCost?: number;
  reason?: string;
  note?: string;
  proofImageUrl?: string;
  expiredAt?: string;
  actorName: string;
  createdAt: string;
}

export const INGREDIENT_GROUPS: readonly IngredientGroup[] = [
  'Daging & Telur',
  'Roti & Sayur',
  'Saus & Bumbu',
  'Bahan Minuman',
  'Kemasan / Lainnya',
];

export const WASTE_REASONS = [
  'Basi / Expired',
  'Rusak / Layu',
  'Tumpah / Gagal Masak',
  'Lainnya',
] as const;

const GROUP_BADGE_MAP: Record<IngredientGroup, string> = {
  'Daging & Telur': 'bg-[#FFE4E6] text-[#BE123C]',
  'Roti & Sayur': 'bg-[#D1FAE5] text-[#047857]',
  'Saus & Bumbu': 'bg-[#FEF3C7] text-[#B45309]',
  'Bahan Minuman': 'bg-[#E0F2FE] text-[#0369A1]',
  'Kemasan / Lainnya': 'bg-[#F3E8FF] text-[#6D28D9]',
};

const VALID_UNITS = new Set<IngredientUnit>(['gram', 'ml', 'pcs']);
const VALID_GROUPS = new Set<IngredientGroup>(INGREDIENT_GROUPS);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function generateIngredientId(): string {
  return `ing-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function generateMutationId(): string {
  return `ingmut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getIngredientGroupBadgeClass(group: string): string {
  if (VALID_GROUPS.has(group as IngredientGroup)) {
    return GROUP_BADGE_MAP[group as IngredientGroup];
  }
  return 'bg-[#F3E8FF] text-[#6D28D9]';
}

export function formatUnitCost(unitCost: number, unit: IngredientUnit): string {
  return `Rp ${unitCost.toLocaleString('id-ID', { maximumFractionDigits: 2 })} / ${unit}`;
}

export function getDefaultMinStock(unit: IngredientUnit): number {
  return unit === 'pcs' ? 5 : 100;
}

export function getIngredientStatus(item: Ingredient): {
  key: 'out' | 'expired' | 'expiring' | 'low' | 'safe';
  label: string;
  className: string;
} {
  if (item.stock <= 0) {
    return {
      key: 'out',
      label: 'Habis',
      className: 'bg-[#FFE4E6] text-[#BE123C]',
    };
  }
  const tier = getExpiryTier(item.expiredAt, item.stock);
  if (tier === 'expired') {
    return {
      key: 'expired',
      label: 'Expired',
      className: 'bg-[#FFE4E6] text-[#BE123C]',
    };
  }
  if (tier === 'critical' || tier === 'warning') {
    return {
      key: 'expiring',
      label: 'Segera Expired',
      className: 'bg-[#FEF3C7] text-[#B45309]',
    };
  }
  if (item.stock <= item.minStock) {
    return {
      key: 'low',
      label: 'Stok Tipis',
      className: 'bg-[#FFEDD5] text-[#C2410C]',
    };
  }
  return {
    key: 'safe',
    label: 'Aman',
    className: 'bg-[#D1FAE5] text-[#047857]',
  };
}

function normalizeIngredient(raw: unknown): Ingredient | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return null;
  const trimmedName = obj.name.trim();
  if (!trimmedName) return null;

  const rawUnit = typeof obj.unit === 'string' ? obj.unit : 'gram';
  const unit: IngredientUnit = VALID_UNITS.has(rawUnit as IngredientUnit)
    ? (rawUnit as IngredientUnit)
    : 'gram';

  let group: IngredientGroup = 'Saus & Bumbu';
  if (typeof obj.group === 'string' && VALID_GROUPS.has(obj.group as IngredientGroup)) {
    group = obj.group as IngredientGroup;
  } else if (obj.category === 'minuman') {
    group = 'Bahan Minuman';
  }

  const rawStock = Number(obj.stock);
  const stock = Number.isFinite(rawStock) && rawStock > 0 ? round2(rawStock) : 0;

  const rawMinStock = Number(obj.minStock);
  const minStock =
    Number.isFinite(rawMinStock) && rawMinStock >= 0
      ? Math.floor(rawMinStock)
      : getDefaultMinStock(unit);

  const rawUnitCost =
    typeof obj.unitCost === 'number'
      ? obj.unitCost
      : typeof obj.costPrice === 'number'
        ? obj.costPrice
        : undefined;
  const unitCost =
    typeof rawUnitCost === 'number' && Number.isFinite(rawUnitCost) && rawUnitCost > 0
      ? round2(rawUnitCost)
      : undefined;

  const expiredAt =
    typeof obj.expiredAt === 'string' && obj.expiredAt.trim()
      ? obj.expiredAt.trim()
      : undefined;

  const lastRestockedAt =
    typeof obj.lastRestockedAt === 'string' && obj.lastRestockedAt.trim()
      ? obj.lastRestockedAt.trim()
      : undefined;

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : nowIso;
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : createdAt;

  return {
    id: obj.id,
    name: trimmedName,
    group,
    unit,
    stock,
    minStock,
    ...(expiredAt ? { expiredAt } : {}),
    ...(unitCost !== undefined ? { unitCost } : {}),
    ...(lastRestockedAt ? { lastRestockedAt } : {}),
    createdAt,
    updatedAt,
  };
}

function sortIngredientsAlphabetical(items: Ingredient[]): Ingredient[] {
  return [...items].sort((a, b) =>
    a.name.localeCompare(b.name, 'id-ID', { sensitivity: 'base' }),
  );
}

export function getIngredients(): Ingredient[] {
  try {
    const raw = window.localStorage.getItem(INGREDIENTS_STORAGE_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const normalized: Ingredient[] = [];
    for (const item of parsed) {
      const next = normalizeIngredient(item);
      if (next) normalized.push(next);
    }
    return sortIngredientsAlphabetical(normalized);
  } catch {
    return [];
  }
}

export function saveIngredients(items: Ingredient[]): Ingredient[] {
  const sorted = sortIngredientsAlphabetical(items);
  try {
    window.localStorage.setItem(INGREDIENTS_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    // Abaikan error akses localStorage
  }
  return sorted;
}

export function getIngredientMutations(): IngredientMutation[] {
  try {
    const raw = window.localStorage.getItem(INGREDIENT_MUTATIONS_STORAGE_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as IngredientMutation[])
      .filter(
        (item): item is IngredientMutation =>
          Boolean(item && typeof item === 'object' && typeof item.id === 'string'),
      )
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch {
    return [];
  }
}

function saveIngredientMutations(mutations: IngredientMutation[]): IngredientMutation[] {
  const sorted = [...mutations].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  try {
    window.localStorage.setItem(
      INGREDIENT_MUTATIONS_STORAGE_KEY,
      JSON.stringify(sorted),
    );
  } catch {
    // Abaikan error akses localStorage
  }
  return sorted;
}

export type RecordIngredientInParams =
  | {
      mode: 'new';
      name: string;
      group: IngredientGroup;
      unit: IngredientUnit;
      qty: number;
      expiredAt?: string;
      totalCost?: number;
      note?: string;
      actorName: string;
    }
  | {
      mode: 'restock';
      ingredientId: string;
      qty: number;
      expiredAt?: string;
      totalCost?: number;
      note?: string;
      actorName: string;
    };

export function recordIngredientIn(params: RecordIngredientInParams): {
  ingredient: Ingredient;
  ingredients: Ingredient[];
  mutations: IngredientMutation[];
} {
  const safeQty = Math.floor(Number(params.qty));
  if (!Number.isFinite(safeQty) || safeQty < 1) {
    throw new Error('Jumlah bahan masuk harus bilangan bulat minimal 1.');
  }

  const nowIso = new Date().toISOString();
  const trimmedExpiredAt = params.expiredAt?.trim() || undefined;
  const trimmedNote = params.note?.trim() || undefined;
  const safeActor = params.actorName.trim() || 'Kasir';
  const validTotalCost =
    typeof params.totalCost === 'number' &&
    Number.isFinite(params.totalCost) &&
    params.totalCost > 0
      ? Math.round(params.totalCost)
      : undefined;

  const existingList = getIngredients();
  let targetIngredient: Ingredient;
  let nextList: Ingredient[];
  let mutationUnitCost: number | undefined;

  if (params.mode === 'new') {
    const trimmedName = params.name.trim();
    if (!trimmedName) {
      throw new Error('Nama bahan tidak boleh kosong.');
    }
    const unitCost =
      validTotalCost !== undefined ? round2(validTotalCost / safeQty) : undefined;
    mutationUnitCost = unitCost;

    targetIngredient = {
      id: generateIngredientId(),
      name: trimmedName,
      group: params.group,
      unit: params.unit,
      stock: safeQty,
      minStock: getDefaultMinStock(params.unit),
      ...(trimmedExpiredAt ? { expiredAt: trimmedExpiredAt } : {}),
      ...(unitCost !== undefined ? { unitCost } : {}),
      lastRestockedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    nextList = [...existingList, targetIngredient];
  } else {
    const idx = existingList.findIndex((item) => item.id === params.ingredientId);
    if (idx === -1) {
      throw new Error('Bahan tidak ditemukan.');
    }
    const current = existingList[idx];
    const oldStock = Math.max(0, current.stock);
    const newStock = round2(oldStock + safeQty);

    let nextUnitCost = current.unitCost;
    if (validTotalCost !== undefined) {
      if (oldStock > 0 && current.unitCost && current.unitCost > 0) {
        nextUnitCost = round2(
          (oldStock * current.unitCost + validTotalCost) / (oldStock + safeQty),
        );
      } else {
        nextUnitCost = round2(validTotalCost / safeQty);
      }
      mutationUnitCost = round2(validTotalCost / safeQty);
    }

    let nextExpiredAt = current.expiredAt;
    if (trimmedExpiredAt) {
      const newDays = getDaysUntilExpiry(trimmedExpiredAt);
      const currentDays = getDaysUntilExpiry(current.expiredAt);
      const shouldReplace =
        oldStock <= 0 ||
        !current.expiredAt ||
        (newDays !== null && currentDays !== null && newDays < currentDays) ||
        (newDays !== null && currentDays === null);
      if (shouldReplace) {
        nextExpiredAt = trimmedExpiredAt;
      }
    }

    targetIngredient = {
      ...current,
      stock: newStock,
      ...(nextUnitCost !== undefined ? { unitCost: nextUnitCost } : {}),
      ...(nextExpiredAt ? { expiredAt: nextExpiredAt } : {}),
      lastRestockedAt: nowIso,
      updatedAt: nowIso,
    };

    nextList = existingList.map((item, i) => (i === idx ? targetIngredient : item));
  }

  const savedIngredients = saveIngredients(nextList);

  const newMutation: IngredientMutation = {
    id: generateMutationId(),
    ingredientId: targetIngredient.id,
    ingredientName: targetIngredient.name,
    unit: targetIngredient.unit,
    type: 'in',
    qtyChange: safeQty,
    stockAfter: targetIngredient.stock,
    ...(validTotalCost !== undefined ? { totalCost: validTotalCost } : {}),
    ...(validTotalCost !== undefined && mutationUnitCost !== undefined
      ? { unitCost: mutationUnitCost }
      : {}),
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(trimmedExpiredAt ? { expiredAt: trimmedExpiredAt } : {}),
    actorName: safeActor,
    createdAt: nowIso,
  };

  const savedMutations = saveIngredientMutations([
    newMutation,
    ...getIngredientMutations(),
  ]);

  return {
    ingredient: targetIngredient,
    ingredients: savedIngredients,
    mutations: savedMutations,
  };
}

export function recordIngredientWaste(params: {
  ingredientId: string;
  qty: number;
  reason: string;
  note?: string;
  proofImageUrl?: string;
  actorName: string;
}): {
  ingredient: Ingredient;
  ingredients: Ingredient[];
  mutations: IngredientMutation[];
} {
  const safeQty = Math.floor(Number(params.qty));
  if (!Number.isFinite(safeQty) || safeQty < 1) {
    throw new Error('Jumlah waste harus bilangan bulat minimal 1.');
  }

  const existingList = getIngredients();
  const idx = existingList.findIndex((item) => item.id === params.ingredientId);
  if (idx === -1) {
    throw new Error('Bahan tidak ditemukan.');
  }

  const current = existingList[idx];
  if (safeQty > current.stock) {
    throw new Error('Jumlah waste melebihi sisa stok tersedia.');
  }

  const nowIso = new Date().toISOString();
  const nextStock = round2(Math.max(0, current.stock - safeQty));
  const lossValue =
    current.unitCost && current.unitCost > 0
      ? Math.round(safeQty * current.unitCost)
      : undefined;
  const trimmedReason = params.reason.trim() || 'Lainnya';
  const trimmedNote = params.note?.trim() || undefined;
  const trimmedProof = params.proofImageUrl?.trim() || undefined;
  const safeActor = params.actorName.trim() || 'Kasir';

  const updatedIngredient: Ingredient = {
    ...current,
    stock: nextStock,
    updatedAt: nowIso,
  };

  const nextList = existingList.map((item, i) =>
    i === idx ? updatedIngredient : item,
  );
  const savedIngredients = saveIngredients(nextList);

  const newMutation: IngredientMutation = {
    id: generateMutationId(),
    ingredientId: updatedIngredient.id,
    ingredientName: updatedIngredient.name,
    unit: updatedIngredient.unit,
    type: 'waste',
    qtyChange: -safeQty,
    stockAfter: nextStock,
    ...(lossValue !== undefined ? { totalCost: lossValue } : {}),
    ...(current.unitCost && current.unitCost > 0
      ? { unitCost: current.unitCost }
      : {}),
    reason: trimmedReason,
    ...(trimmedNote ? { note: trimmedNote } : {}),
    ...(trimmedProof ? { proofImageUrl: trimmedProof } : {}),
    actorName: safeActor,
    createdAt: nowIso,
  };

  const savedMutations = saveIngredientMutations([
    newMutation,
    ...getIngredientMutations(),
  ]);

  return {
    ingredient: updatedIngredient,
    ingredients: savedIngredients,
    mutations: savedMutations,
  };
}

export function updateIngredientInfo(
  id: string,
  patch: {
    name: string;
    group: IngredientGroup;
    minStock: number;
    expiredAt?: string;
    unit?: IngredientUnit;
    unitCost?: number;
  },
): { ingredient: Ingredient; ingredients: Ingredient[] } {
  const existingList = getIngredients();
  const idx = existingList.findIndex((item) => item.id === id);
  if (idx === -1) {
    throw new Error('Bahan tidak ditemukan.');
  }

  const current = existingList[idx];
  const trimmedName = patch.name.trim();
  if (!trimmedName) {
    throw new Error('Nama bahan tidak boleh kosong.');
  }

  const nextUnit: IngredientUnit =
    patch.unit && current.stock <= 0 ? patch.unit : current.unit;
  const nextMinStock = Math.max(0, Math.floor(Number(patch.minStock) || 0));
  const nextExpiredAt = patch.expiredAt?.trim() || undefined;

  let nextUnitCost = current.unitCost;
  if (patch.unitCost !== undefined) {
    nextUnitCost =
      Number.isFinite(patch.unitCost) && patch.unitCost > 0
        ? round2(patch.unitCost)
        : undefined;
  }

  const updatedIngredient: Ingredient = {
    ...current,
    name: trimmedName,
    group: patch.group,
    unit: nextUnit,
    minStock: nextMinStock,
    expiredAt: nextExpiredAt,
    unitCost: nextUnitCost,
    updatedAt: new Date().toISOString(),
  };

  const nextList = existingList.map((item, i) =>
    i === idx ? updatedIngredient : item,
  );
  const savedIngredients = saveIngredients(nextList);

  return {
    ingredient: updatedIngredient,
    ingredients: savedIngredients,
  };
}

export interface IngredientOpnameEntry {
  ingredientId: string;
  actualStock: number;
  itemNote?: string;
}

export interface IngredientOpnameResult {
  ingredients: Ingredient[];
  mutations: IngredientMutation[];
  adjustedCount: number;
  totalDiffValue: number;
}

export function recordIngredientOpname(
  entries: IngredientOpnameEntry[],
  actorName: string,
  generalNote?: string,
): IngredientOpnameResult {
  const items = getIngredients();
  const entryMap = new Map<string, IngredientOpnameEntry>();
  for (const entry of entries) {
    if (!entry.ingredientId) continue;
    const cleanActual = Math.max(0, Math.round(Number(entry.actualStock) * 100) / 100);
    if (!Number.isFinite(cleanActual)) continue;
    entryMap.set(entry.ingredientId, { ...entry, actualStock: cleanActual });
  }

  const nowIso = new Date().toISOString();
  const newMutations: IngredientMutation[] = [];
  let totalDiffValue = 0;

  const nextItems = items.map((item) => {
    const entry = entryMap.get(item.id);
    if (!entry) return item;

    const systemStock = Math.round(Math.max(0, item.stock) * 100) / 100;
    const diff = Math.round((entry.actualStock - systemStock) * 100) / 100;
    if (diff === 0) return item;

    const unitCost = item.unitCost ?? 0;
    const diffValue = Math.round(diff * unitCost);
    totalDiffValue += diffValue;

    const noteParts = [
      `Stok Opname (Sistem ${systemStock} -> Fisik ${entry.actualStock} ${item.unit})`,
      entry.itemNote?.trim() || '',
      generalNote?.trim() || '',
    ].filter(Boolean);

    newMutations.push({
      id: `ing-mut-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ingredientId: item.id,
      ingredientName: item.name,
      unit: item.unit,
      type: 'opname',
      qtyChange: diff,
      stockAfter: entry.actualStock,
      ...(unitCost > 0
        ? {
            unitCost,
            totalCost: Math.round(Math.abs(diff) * unitCost),
          }
        : {}),
      reason: 'Stok Opname (SO)',
      note: noteParts.join(' • '),
      actorName: actorName.trim() || 'Kasir',
      createdAt: nowIso,
    });

    return {
      ...item,
      stock: entry.actualStock,
      updatedAt: nowIso,
    };
  });

  if (newMutations.length > 0) {
    saveIngredients(nextItems);
    const existingMutations = getIngredientMutations();
    try {
      window.localStorage.setItem(
        INGREDIENT_MUTATIONS_STORAGE_KEY,
        JSON.stringify([...newMutations, ...existingMutations]),
      );
    } catch {
      // Abaikan error localStorage
    }
  }

  return {
    ingredients: nextItems,
    mutations: newMutations,
    adjustedCount: newMutations.length,
    totalDiffValue,
  };
}

export function deleteIngredient(id: string): Ingredient[] {
  const next = getIngredients().filter((item) => item.id !== id);
  return saveIngredients(next);
}

export interface RecipeMetrics {
  hpp: number;
  availablePortions: number;
  limitingIngredientName: string | null;
  missingCostCount: number;
  missingIngredientCount: number;
}

export function calculateRecipeMetrics(
  recipe: RecipeItem[] | undefined,
  ingredients: Ingredient[],
): RecipeMetrics {
  if (!recipe || recipe.length === 0) {
    return {
      hpp: 0,
      availablePortions: 0,
      limitingIngredientName: null,
      missingCostCount: 0,
      missingIngredientCount: 0,
    };
  }

  const ingredientMap = new Map<string, Ingredient>();
  for (const ing of ingredients) {
    ingredientMap.set(ing.id, ing);
  }

  let rawHpp = 0;
  let minPortions = Number.POSITIVE_INFINITY;
  let limitingIngredientName: string | null = null;
  let missingCostCount = 0;
  let missingIngredientCount = 0;

  for (const item of recipe) {
    const ing = ingredientMap.get(item.ingredientId);
    if (!ing) {
      missingIngredientCount += 1;
      continue;
    }

    if (ing.unitCost && ing.unitCost > 0) {
      rawHpp += item.qty * ing.unitCost;
    } else {
      missingCostCount += 1;
    }

    const portions = item.qty > 0 ? Math.floor(ing.stock / item.qty) : 0;
    if (portions < minPortions) {
      minPortions = portions;
      limitingIngredientName = ing.name;
    }
  }

  const availablePortions =
    missingIngredientCount > 0
      ? 0
      : Number.isFinite(minPortions)
        ? Math.max(0, minPortions)
        : 0;

  return {
    hpp: Math.round(rawHpp),
    availablePortions,
    limitingIngredientName,
    missingCostCount,
    missingIngredientCount,
  };
}

export function deductIngredientsForSale(
  usages: Array<{ ingredientId: string; qty: number }>,
  orderLabel: string,
  actorName: string,
): { ingredients: Ingredient[]; mutations: IngredientMutation[] } {
  const aggregated = new Map<string, number>();
  for (const usage of usages) {
    if (!usage.ingredientId) continue;
    const qty = Number(usage.qty);
    if (!Number.isFinite(qty) || qty <= 0) continue;
    aggregated.set(usage.ingredientId, (aggregated.get(usage.ingredientId) ?? 0) + qty);
  }

  if (aggregated.size === 0) {
    return {
      ingredients: getIngredients(),
      mutations: getIngredientMutations(),
    };
  }

  const existingIngredients = getIngredients();
  const nowIso = new Date().toISOString();
  const safeActor = actorName.trim() || 'Kasir';
  const newMutations: IngredientMutation[] = [];

  const nextIngredients = existingIngredients.map((ing) => {
    const rawQty = aggregated.get(ing.id);
    if (!rawQty) return ing;
    const totalQty = round2(rawQty);
    const nextStock = Math.max(0, Math.round((ing.stock - totalQty) * 100) / 100);
    const totalCost =
      ing.unitCost && ing.unitCost > 0 ? Math.round(totalQty * ing.unitCost) : undefined;

    newMutations.push({
      id: generateMutationId(),
      ingredientId: ing.id,
      ingredientName: ing.name,
      unit: ing.unit,
      type: 'usage',
      qtyChange: -totalQty,
      stockAfter: nextStock,
      ...(ing.unitCost && ing.unitCost > 0 ? { unitCost: ing.unitCost } : {}),
      ...(totalCost !== undefined ? { totalCost } : {}),
      note: orderLabel,
      actorName: safeActor,
      createdAt: nowIso,
    });

    return {
      ...ing,
      stock: nextStock,
      updatedAt: nowIso,
    };
  });

  if (newMutations.length === 0) {
    return {
      ingredients: existingIngredients,
      mutations: getIngredientMutations(),
    };
  }

  const savedIngredients = saveIngredients(nextIngredients);
  const savedMutations = saveIngredientMutations([
    ...newMutations,
    ...getIngredientMutations(),
  ]);

  return {
    ingredients: savedIngredients,
    mutations: savedMutations,
  };
}

// Legacy compatibility exports (untuk menghindari error kompilasi pada file lama yang belum dihapus)
export type IngredientCategory = 'masakan' | 'minuman';
export interface IngredientItem {
  id: string;
  name: string;
  category: IngredientCategory;
  unit: IngredientUnit;
  stock: number;
  costPrice: number;
  expiredAt?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export function createIngredient(
  payload: Omit<IngredientItem, 'id' | 'createdAt' | 'updatedAt'>,
): IngredientItem[] {
  recordIngredientIn({
    mode: 'new',
    name: payload.name,
    group: payload.category === 'minuman' ? 'Bahan Minuman' : 'Saus & Bumbu',
    unit: payload.unit,
    qty: Math.max(1, Math.floor(payload.stock || 1)),
    expiredAt: payload.expiredAt,
    totalCost: payload.costPrice > 0 ? payload.costPrice : undefined,
    note: payload.note,
    actorName: 'Kasir',
  });
  return [];
}

export function updateIngredient(
  id: string,
  payload: Partial<Omit<IngredientItem, 'id' | 'createdAt'>>,
): IngredientItem[] {
  const existing = getIngredients().find((item) => item.id === id);
  if (!existing) return [];
  updateIngredientInfo(id, {
    name: payload.name ?? existing.name,
    group:
      payload.category === 'minuman'
        ? 'Bahan Minuman'
        : existing.group,
    minStock: existing.minStock,
    expiredAt: payload.expiredAt ?? existing.expiredAt,
    unit: payload.unit ?? existing.unit,
    unitCost: payload.costPrice,
  });
  return [];
}

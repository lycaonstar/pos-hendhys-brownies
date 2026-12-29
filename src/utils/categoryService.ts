import type { RestockType } from '../types/pos';

// TODO (Backend): migrasi ke tabel categories di PostgreSQL
export const CATEGORIES_STORAGE_KEY = 'hb_categories';
const CATEGORY_SCOPE_MIGRATION_KEY = 'hb_categories_scope_v1';
const PRODUCTS_STORAGE_KEY = 'hb_products';

export type CategoryScope = 'retail' | 'cafe';

export type CategoryColorKey =
  | 'purple'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'indigo'
  | 'teal'
  | 'slate';

export interface CategoryItem {
  id: string;
  name: string;
  colorKey: CategoryColorKey;
  defaultRestockType: RestockType;
  scope: CategoryScope;
}

export interface CategoryColorOption {
  key: CategoryColorKey;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const CATEGORY_COLOR_OPTIONS: readonly CategoryColorOption[] = [
  {
    key: 'purple',
    label: 'Ungu',
    badgeClass: 'bg-[#EDE9FE] text-[#7C3AED]',
    dotClass: 'bg-[#7C3AED]',
  },
  {
    key: 'blue',
    label: 'Biru',
    badgeClass: 'bg-[#E0F2FE] text-[#0EA5E9]',
    dotClass: 'bg-[#0EA5E9]',
  },
  {
    key: 'emerald',
    label: 'Hijau',
    badgeClass: 'bg-[#D1FAE5] text-[#10B981]',
    dotClass: 'bg-[#10B981]',
  },
  {
    key: 'amber',
    label: 'Kuning',
    badgeClass: 'bg-[#FEF3C7] text-[#D97706]',
    dotClass: 'bg-[#D97706]',
  },
  {
    key: 'rose',
    label: 'Merah Muda',
    badgeClass: 'bg-[#FFE4E6] text-[#BE123C]',
    dotClass: 'bg-[#BE123C]',
  },
  {
    key: 'indigo',
    label: 'Indigo',
    badgeClass: 'bg-[#E0E7FF] text-[#4338CA]',
    dotClass: 'bg-[#4338CA]',
  },
  {
    key: 'teal',
    label: 'Teal',
    badgeClass: 'bg-[#CCFBF1] text-[#0F766E]',
    dotClass: 'bg-[#0F766E]',
  },
  {
    key: 'slate',
    label: 'Abu-abu',
    badgeClass: 'bg-[#F1F5F9] text-[#475569]',
    dotClass: 'bg-[#475569]',
  },
];

export const DEFAULT_CATEGORIES: readonly CategoryItem[] = [
  // Jalur Retail (6)
  {
    id: 'cat-frozen-food',
    name: 'Frozen Food',
    colorKey: 'blue',
    defaultRestockType: 'pcs',
    scope: 'retail',
  },
  {
    id: 'cat-es-krim',
    name: 'Es Krim',
    colorKey: 'rose',
    defaultRestockType: 'pcs',
    scope: 'retail',
  },
  {
    id: 'cat-minuman-kemasan',
    name: 'Minuman Kemasan',
    colorKey: 'purple',
    defaultRestockType: 'pcs',
    scope: 'retail',
  },
  {
    id: 'cat-brownies',
    name: 'Brownies',
    colorKey: 'indigo',
    defaultRestockType: 'box',
    scope: 'retail',
  },
  {
    id: 'cat-tepung',
    name: 'Tepung',
    colorKey: 'emerald',
    defaultRestockType: 'karung',
    scope: 'retail',
  },
  {
    id: 'cat-bahan-kering-bumbu',
    name: 'Bahan Kering / Bumbu',
    colorKey: 'teal',
    defaultRestockType: 'pcs',
    scope: 'retail',
  },
  // Jalur Cafe (3)
  {
    id: 'cat-burger-kebab',
    name: 'Burger & Kebab',
    colorKey: 'amber',
    defaultRestockType: 'box',
    scope: 'cafe',
  },
  {
    id: 'cat-minuman-cafe',
    name: 'Minuman Cafe',
    colorKey: 'rose',
    defaultRestockType: 'pcs',
    scope: 'cafe',
  },
  {
    id: 'cat-makanan-cafe',
    name: 'Makanan Cafe',
    colorKey: 'indigo',
    defaultRestockType: 'pcs',
    scope: 'cafe',
  },
];

const OLD_DEFAULT_CATEGORY_NAMES = new Set([
  'brownies',
  'frozen food',
  'bahan makanan',
  'burger & kebab',
  'minuman',
  'tepung',
]);

const FALLBACK_BADGE_CLASS = 'bg-[#F3E8FF] text-[#6D28D9]';

function inferCategoryScope(name: string): CategoryScope {
  const normalized = name.trim().toLowerCase();
  if (
    normalized.includes('burger') ||
    normalized.includes('kebab') ||
    normalized.includes('cafe') ||
    normalized.includes('kopi')
  ) {
    return 'cafe';
  }
  return 'retail';
}

function normalizeCategory(item: Partial<CategoryItem> & { name: string }): CategoryItem {
  return {
    id: item.id || `cat-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: item.name.trim(),
    colorKey: item.colorKey ?? 'purple',
    defaultRestockType: item.defaultRestockType ?? 'pcs',
    scope: item.scope === 'cafe' ? 'cafe' : 'retail',
  };
}

function cloneDefaultCategories(): CategoryItem[] {
  return DEFAULT_CATEGORIES.map((item) => ({ ...item }));
}

function migrateProductsForCategorySplit(): void {
  try {
    const rawProducts = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!rawProducts) return;
    const parsed = JSON.parse(rawProducts) as unknown;
    if (!Array.isArray(parsed)) return;

    let changed = false;
    const nextProducts = parsed.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      const product = entry as { category?: string; tagLabel?: string };
      const cat = (product.category ?? '').trim();
      if (cat === 'Bahan Makanan') {
        changed = true;
        return {
          ...product,
          category: 'Bahan Kering / Bumbu',
          tagLabel: 'Bahan Kering / Bumbu',
        };
      }
      if (cat === 'Minuman') {
        changed = true;
        return {
          ...product,
          category: 'Minuman Kemasan',
          tagLabel: 'Minuman Kemasan',
        };
      }
      return entry;
    });

    if (changed) {
      window.localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(nextProducts));
    }
  } catch {
    // Abaikan error migrasi produk
  }
}

function runScopeMigrationIfNeeded(existingCategories: CategoryItem[]): CategoryItem[] {
  try {
    if (window.localStorage.getItem(CATEGORY_SCOPE_MIGRATION_KEY) === 'done') {
      return existingCategories.map((item) => normalizeCategory(item));
    }

    const oldIdByName = new Map<string, string>();
    for (const item of existingCategories) {
      oldIdByName.set(item.name.trim().toLowerCase(), item.id);
    }

    const migratedDefaults: CategoryItem[] = DEFAULT_CATEGORIES.map((def) => {
      const preservedId = oldIdByName.get(def.name.trim().toLowerCase());
      return {
        ...def,
        id: preservedId || def.id,
      };
    });

    const newDefaultNames = new Set(
      migratedDefaults.map((item) => item.name.trim().toLowerCase()),
    );

    const preservedCustomCategories: CategoryItem[] = [];
    for (const item of existingCategories) {
      const lowerName = item.name.trim().toLowerCase();
      if (
        !lowerName ||
        OLD_DEFAULT_CATEGORY_NAMES.has(lowerName) ||
        newDefaultNames.has(lowerName)
      ) {
        continue;
      }
      preservedCustomCategories.push({
        ...normalizeCategory(item),
        scope:
          item.scope === 'cafe' || item.scope === 'retail'
            ? item.scope
            : inferCategoryScope(item.name),
      });
    }

    const merged = [...migratedDefaults, ...preservedCustomCategories];
    saveCategories(merged);
    migrateProductsForCategorySplit();
    window.localStorage.setItem(CATEGORY_SCOPE_MIGRATION_KEY, 'done');
    return merged;
  } catch {
    return existingCategories.map((item) => normalizeCategory(item));
  }
}

export function saveCategories(categories: CategoryItem[]): void {
  try {
    const normalized = categories.map((item) => normalizeCategory(item));
    window.localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Abaikan error akses localStorage
  }
}

export function getCategories(): CategoryItem[] {
  try {
    const raw = window.localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        const list = parsed as CategoryItem[];
        return runScopeMigrationIfNeeded(list);
      }
    }
  } catch {
    // Abaikan error parse dan lakukan seed ulang
  }

  const seeded = cloneDefaultCategories();
  saveCategories(seeded);
  try {
    window.localStorage.setItem(CATEGORY_SCOPE_MIGRATION_KEY, 'done');
  } catch {
    // Abaikan error akses localStorage
  }
  return seeded;
}

export function getCategoriesByScope(scope: CategoryScope): CategoryItem[] {
  return getCategories().filter((item) => item.scope === scope);
}

export function isCafeCategoryByName(categoryName: string): boolean {
  const normalized = categoryName.trim().toLowerCase();
  if (!normalized) return false;
  const matched = getCategories().find(
    (item) => item.name.trim().toLowerCase() === normalized,
  );
  if (matched) {
    return matched.scope === 'cafe';
  }
  return (
    normalized.includes('burger') ||
    normalized.includes('kebab') ||
    normalized.includes('cafe')
  );
}

export function getCategoryBadgeClass(
  categoryName: string,
  categories?: CategoryItem[],
): string {
  const source = categories ?? getCategories();
  const normalized = categoryName.trim().toLowerCase();
  const matched = source.find((item) => item.name.trim().toLowerCase() === normalized);
  if (!matched) return FALLBACK_BADGE_CLASS;

  const colorOption = CATEGORY_COLOR_OPTIONS.find((opt) => opt.key === matched.colorKey);
  return colorOption ? colorOption.badgeClass : FALLBACK_BADGE_CLASS;
}

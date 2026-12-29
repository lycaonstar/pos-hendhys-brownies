import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, Lock, Plus, X } from 'lucide-react';
import type {
  Product,
  RecipeItem,
  VariantGroup,
  VariantOption,
} from '../../types/pos';
import type { CategoryItem } from '../../utils/categoryService';
import {
  calculateRecipeMetrics,
  type Ingredient,
} from '../../utils/ingredientService';
import { getProducts, saveProducts } from '../../utils/stockService';
import { handleTitleCaseChange } from '../../utils/textFormat';

export interface CafeMenuFormModalProps {
  open: boolean;
  menu: Product | null;
  cafeCategories: CategoryItem[];
  ingredients: Ingredient[];
  onClose: () => void;
  onSaved: (payload: { menu: Product; isNew: boolean }) => void;
}

interface DraftRecipeRow {
  rowId: string;
  ingredientId: string;
  qtyText: string;
}

interface DraftToppingOption {
  id: string;
  label: string;
  priceDelta: string;
}

const SPICE_LEVEL_OPTIONS = [
  'Tidak Pedas',
  'Sedang',
  'Pedas',
  'Ekstra Pedas',
] as const;

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function formatThousandsID(val: string | number): string {
  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

function parseThousandsID(val: string): number {
  return Number(val.replace(/\D/g, '')) || 0;
}

function sanitizeDecimalInput(raw: string): string {
  const normalized = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  if (parts.length <= 1) return normalized;
  return `${parts[0]}.${parts.slice(1).join('')}`;
}

function parseDecimalInput(val: string): number {
  const cleaned = val.replace(/,/g, '.').trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function isBurgerKebabCategory(categoryName: string): boolean {
  const normalized = categoryName.trim().toLowerCase();
  return normalized.includes('burger') || normalized.includes('kebab');
}

export function CafeMenuFormModal({
  open,
  menu,
  cafeCategories,
  ingredients,
  onClose,
  onSaved,
}: CafeMenuFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [priceText, setPriceText] = useState('');
  const [recipeRows, setRecipeRows] = useState<DraftRecipeRow[]>([]);
  const [toppingOptions, setToppingOptions] = useState<DraftToppingOption[]>([]);
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!open) return;

    if (menu) {
      setName(menu.name);
      setCategory(menu.category);
      setPriceText(menu.price > 0 ? formatThousandsID(menu.price) : '');
      setIsActive(menu.isActive !== false);

      if (menu.recipe && menu.recipe.length > 0) {
        setRecipeRows(
          menu.recipe.map((item) => ({
            rowId: makeLocalId('rec'),
            ingredientId: item.ingredientId,
            qtyText: String(item.qty),
          })),
        );
      } else if (ingredients.length > 0) {
        setRecipeRows([{ rowId: makeLocalId('rec'), ingredientId: '', qtyText: '' }]);
      } else {
        setRecipeRows([]);
      }

      const existingTopping = menu.variantGroups?.find(
        (group) =>
          group.title.trim().toLowerCase().includes('topping') ||
          !group.title.trim().toLowerCase().includes('pedas'),
      );
      setToppingOptions(
        existingTopping
          ? existingTopping.options.map((opt) => ({
              id: opt.id || makeLocalId('vo'),
              label: opt.label,
              priceDelta: opt.priceDelta > 0 ? formatThousandsID(opt.priceDelta) : '',
            }))
          : [],
      );
    } else {
      const defaultBurger = cafeCategories.find(
        (cat) => cat.name.trim().toLowerCase() === 'burger & kebab',
      );
      const initialCat = defaultBurger?.name ?? cafeCategories[0]?.name ?? '';
      setName('');
      setCategory(initialCat);
      setPriceText('');
      setIsActive(true);
      setRecipeRows(
        ingredients.length > 0
          ? [{ rowId: makeLocalId('rec'), ingredientId: '', qtyText: '' }]
          : [],
      );
      setToppingOptions([]);
    }
  }, [open, menu, cafeCategories, ingredients.length]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const ingredientMap = useMemo(() => {
    const map = new Map<string, Ingredient>();
    for (const ing of ingredients) {
      map.set(ing.id, ing);
    }
    return map;
  }, [ingredients]);

  const selectedIngredientIds = useMemo(() => {
    const set = new Set<string>();
    for (const row of recipeRows) {
      if (row.ingredientId) set.add(row.ingredientId);
    }
    return set;
  }, [recipeRows]);

  const validRecipe = useMemo<RecipeItem[]>(() => {
    const list: RecipeItem[] = [];
    for (const row of recipeRows) {
      const qty = parseDecimalInput(row.qtyText);
      if (row.ingredientId && qty > 0) {
        list.push({
          ingredientId: row.ingredientId,
          qty: Math.round(qty * 100) / 100,
        });
      }
    }
    return list;
  }, [recipeRows]);

  const metrics = useMemo(
    () => calculateRecipeMetrics(validRecipe, ingredients),
    [validRecipe, ingredients],
  );

  const hasCurrentCategoryInList = useMemo(
    () =>
      cafeCategories.some(
        (cat) => cat.name.trim().toLowerCase() === category.trim().toLowerCase(),
      ),
    [cafeCategories, category],
  );

  if (!open) return null;

  const isEditMode = Boolean(menu);
  const priceNum = parseThousandsID(priceText);
  const profit = priceNum - metrics.hpp;
  const margin = priceNum > 0 ? Math.round((profit / priceNum) * 100) : 0;
  const isBurgerKebab = isBurgerKebabCategory(category);
  const allIngredientsSelected =
    ingredients.length === 0 || selectedIngredientIds.size >= ingredients.length;
  const canSave = Boolean(
    name.trim() && priceNum > 0 && category.trim() && validRecipe.length >= 1,
  );

  const handleAddRecipeRow = () => {
    if (allIngredientsSelected) return;
    setRecipeRows((prev) => [
      ...prev,
      { rowId: makeLocalId('rec'), ingredientId: '', qtyText: '' },
    ]);
  };

  const handleChangeRecipeIngredient = (rowId: string, ingredientId: string) => {
    setRecipeRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ingredientId } : row)),
    );
  };

  const handleChangeRecipeQty = (rowId: string, raw: string) => {
    const sanitized = sanitizeDecimalInput(raw);
    setRecipeRows((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, qtyText: sanitized } : row)),
    );
  };

  const handleRemoveRecipeRow = (rowId: string) => {
    setRecipeRows((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const handleAddToppingOption = () => {
    setToppingOptions((prev) => [
      ...prev,
      { id: makeLocalId('vo'), label: '', priceDelta: '' },
    ]);
  };

  const handleUpdateToppingLabel = (id: string, formatted: string) => {
    setToppingOptions((prev) =>
      prev.map((opt) => (opt.id === id ? { ...opt, label: formatted } : opt)),
    );
  };

  const handleUpdateToppingPrice = (id: string, raw: string) => {
    const formatted = formatThousandsID(raw);
    setToppingOptions((prev) =>
      prev.map((opt) => (opt.id === id ? { ...opt, priceDelta: formatted } : opt)),
    );
  };

  const handleRemoveToppingOption = (id: string) => {
    setToppingOptions((prev) => prev.filter((opt) => opt.id !== id));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSave) return;

    const trimmedName = name.trim();
    const trimmedCategory = category.trim();

    const validToppings: VariantOption[] = toppingOptions
      .map((opt) => ({
        id: opt.id || makeLocalId('vo'),
        label: opt.label.trim(),
        priceDelta: parseThousandsID(opt.priceDelta),
      }))
      .filter((opt) => opt.label.length > 0);

    const nextVariantGroups: VariantGroup[] = [];

    if (isBurgerKebab) {
      const existingSpice = menu?.variantGroups?.find((g) =>
        g.title.trim().toLowerCase().includes('pedas'),
      );
      const spiceOptions: VariantOption[] = SPICE_LEVEL_OPTIONS.map((label) => {
        const matched = existingSpice?.options.find(
          (opt) => opt.label.trim().toLowerCase() === label.toLowerCase(),
        );
        return {
          id: matched?.id || makeLocalId('vo'),
          label,
          priceDelta: 0,
        };
      });
      nextVariantGroups.push({
        id: existingSpice?.id || makeLocalId('vg'),
        title: 'Pilih Level Pedas',
        required: true,
        maxSelect: 1,
        defaultOptionId: spiceOptions[0]?.id,
        options: spiceOptions,
      });
    }

    if (validToppings.length > 0) {
      const existingTopping = menu?.variantGroups?.find((g) =>
        g.title.trim().toLowerCase().includes('topping'),
      );
      nextVariantGroups.push({
        id: existingTopping?.id || makeLocalId('vg'),
        title: 'Tambah Topping',
        required: false,
        maxSelect: validToppings.length,
        options: validToppings,
      });
    }

    const existingProducts = getProducts();
    const savedMenu: Product = {
      ...(menu ?? {}),
      id: menu?.id ?? `cafe-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sku: '',
      name: trimmedName,
      category: trimmedCategory as Product['category'],
      tagLabel: trimmedCategory,
      price: priceNum,
      costPrice: metrics.hpp,
      unit: 'porsi',
      stock: 0,
      minStock: 0,
      productType: 'cafe',
      recipe: validRecipe,
      isActive,
      variantGroups: nextVariantGroups.length > 0 ? nextVariantGroups : undefined,
    };

    const nextProducts = isEditMode
      ? existingProducts.map((item) => (item.id === savedMenu.id ? savedMenu : item))
      : [savedMenu, ...existingProducts];

    saveProducts(nextProducts);
    onSaved({ menu: savedMenu, isNew: !isEditMode });
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cafe-menu-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="max-w-[600px] w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] shadow-2xl bg-white border border-[#E9E4F5] font-sans"
      >
        {/* Header */}
        <div className="shrink-0 px-5 py-4 border-b border-[#E9E4F5] flex items-start justify-between gap-3 bg-[#FCFBFF]">
          <div className="min-w-0">
            <h2
              id="cafe-menu-modal-title"
              className="text-base sm:text-lg font-bold text-[#1F1633] leading-tight"
            >
              {isEditMode ? 'Edit Menu Cafe' : 'Tambah Menu Cafe'}
            </h2>
            <p className="text-xs text-[#6B6080] mt-0.5">
              Susun menu jadi dari bahan dapur. Tanpa barcode/label.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal menu cafe"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {/* 1. Nama Menu */}
          <div className="space-y-1.5">
            <label
              htmlFor="cafe-menu-name"
              className="block text-xs font-semibold text-[#1F1633]"
            >
              Nama Menu <span className="text-[#BE123C]">*</span>
            </label>
            <input
              id="cafe-menu-name"
              type="text"
              value={name}
              onChange={(e) => handleTitleCaseChange(e, setName)}
              placeholder="Contoh: Beef Burger Spesial"
              required
              className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
            />
          </div>

          {/* 2. Kategori & Harga Jual */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="cafe-menu-category"
                className="block text-xs font-semibold text-[#1F1633]"
              >
                Kategori <span className="text-[#BE123C]">*</span>
              </label>
              <select
                id="cafe-menu-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-sm font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
              >
                {!hasCurrentCategoryInList && category && (
                  <option value={category}>{category}</option>
                )}
                {cafeCategories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="cafe-menu-price"
                className="block text-xs font-semibold text-[#1F1633]"
              >
                Harga Jual / porsi <span className="text-[#BE123C]">*</span>
              </label>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-xs font-semibold text-[#6B6080] pointer-events-none">
                  Rp
                </span>
                <input
                  id="cafe-menu-price"
                  type="text"
                  inputMode="numeric"
                  value={priceText}
                  onChange={(e) => setPriceText(formatThousandsID(e.target.value))}
                  placeholder="0"
                  required
                  className="w-full h-10 pl-10 pr-3.5 rounded-xl border border-[#E9E4F5] bg-white text-sm font-semibold text-[#1F1633] tabular-nums placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
                />
              </div>
            </div>
          </div>

          {/* 3. Resep / Takaran per 1 Porsi */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1F1633]">
                Resep / Takaran per 1 Porsi <span className="text-[#BE123C]">*</span>
              </span>
              <button
                type="button"
                onClick={handleAddRecipeRow}
                disabled={allIngredientsSelected}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3E8FF] text-[#6D28D9] hover:bg-[#6D28D9] hover:text-white disabled:opacity-45 disabled:hover:bg-[#F3E8FF] disabled:hover:text-[#6D28D9] disabled:cursor-not-allowed text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Bahan</span>
              </button>
            </div>

            {ingredients.length === 0 ? (
              <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#92400E]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                <span>
                  Belum ada bahan baku di dapur. Tambahkan dulu di menu Bahan Masakan &amp;
                  Minuman.
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                {recipeRows.map((row) => {
                  const selectedIng = row.ingredientId
                    ? ingredientMap.get(row.ingredientId)
                    : undefined;
                  const qtyNum = parseDecimalInput(row.qtyText);
                  const hasUnitCost = Boolean(
                    selectedIng && selectedIng.unitCost && selectedIng.unitCost > 0,
                  );
                  const rowSubtotal =
                    selectedIng && hasUnitCost && qtyNum > 0
                      ? Math.round(qtyNum * (selectedIng.unitCost ?? 0))
                      : 0;

                  const availableOptions = ingredients.filter(
                    (ing) =>
                      ing.id === row.ingredientId || !selectedIngredientIds.has(ing.id),
                  );

                  return (
                    <div
                      key={row.rowId}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]/70"
                    >
                      <select
                        aria-label="Pilih bahan baku"
                        value={row.ingredientId}
                        onChange={(e) =>
                          handleChangeRecipeIngredient(row.rowId, e.target.value)
                        }
                        className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-[#E9E4F5] bg-white text-xs font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                      >
                        <option value="">Pilih bahan baku...</option>
                        {availableOptions.map((ing) => (
                          <option key={ing.id} value={ing.id}>
                            {ing.name} ({ing.unit})
                          </option>
                        ))}
                      </select>

                      <div className="relative w-28 shrink-0 flex items-center">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={row.qtyText}
                          onChange={(e) => handleChangeRecipeQty(row.rowId, e.target.value)}
                          placeholder="Takaran"
                          aria-label="Takaran bahan"
                          className="w-full h-9 pl-2.5 pr-11 rounded-lg border border-[#E9E4F5] bg-white text-xs font-semibold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9]"
                        />
                        {selectedIng && (
                          <span className="absolute right-2.5 text-[10.5px] font-semibold text-[#6B6080] pointer-events-none">
                            {selectedIng.unit}
                          </span>
                        )}
                      </div>

                      <div className="w-24 shrink-0 text-right tabular-nums">
                        {selectedIng && !hasUnitCost ? (
                          <span className="text-[10.5px] font-semibold text-[#B45309] leading-tight block">
                            Modal belum diisi
                          </span>
                        ) : (
                          <span className="text-xs font-bold text-[#1F1633]">
                            Rp {rowSubtotal.toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveRecipeRow(row.rowId)}
                        aria-label="Hapus baris bahan"
                        className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center transition-colors shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Strip Ringkasan HPP & Laba */}
            <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl p-3.5 grid grid-cols-3 gap-2 text-xs tabular-nums">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6B6080]">Modal (HPP)</p>
                <p className="text-sm font-bold text-[#1F1633] mt-0.5 truncate">
                  Rp {metrics.hpp.toLocaleString('id-ID')}
                </p>
                {metrics.missingCostCount > 0 && (
                  <p className="text-[10.5px] font-medium text-[#B45309] mt-0.5 leading-tight">
                    {metrics.missingCostCount} bahan belum bermodal
                  </p>
                )}
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6B6080]">Laba Kotor</p>
                <p
                  className={`text-sm font-bold mt-0.5 truncate ${
                    profit >= 0 ? 'text-[#059669]' : 'text-[#BE123C]'
                  }`}
                >
                  Rp {profit.toLocaleString('id-ID')}
                </p>
                <p
                  className={`text-[10.5px] font-semibold mt-0.5 ${
                    profit >= 0 ? 'text-[#059669]' : 'text-[#BE123C]'
                  }`}
                >
                  ({margin}%)
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#6B6080]">Siap Jual</p>
                <p className="text-sm font-bold text-[#2E1065] mt-0.5 truncate">
                  {metrics.availablePortions} porsi
                </p>
                {metrics.limitingIngredientName && (
                  <p className="text-[10.5px] text-[#6B6080] mt-0.5 truncate">
                    Batas: {metrics.limitingIngredientName}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* 4. Varian & Topping */}
          <div className="space-y-2.5 pt-1">
            <span className="block text-xs font-semibold text-[#1F1633]">
              Varian &amp; Topping
            </span>

            {isBurgerKebab ? (
              <div className="space-y-2.5">
                {/* Kartu Terkunci: Pilih Level Pedas */}
                <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F1633]">
                      <Lock className="w-3.5 h-3.5 text-[#6D28D9]" />
                      <span>Pilih Level Pedas</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-[10.5px] font-semibold">
                      Wajib • Pilih 1
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SPICE_LEVEL_OPTIONS.map((level) => (
                      <span
                        key={level}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#E9E4F5] text-[11px] font-semibold text-[#1F1633]"
                      >
                        {level}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Kartu Header Terkunci: Tambah Topping */}
                <div className="rounded-xl border border-[#E9E4F5] bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F1633]">
                      <Lock className="w-3.5 h-3.5 text-[#6D28D9]" />
                      <span>Tambah Topping</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#F8F7FC] border border-[#E9E4F5] text-[#6B6080] text-[10.5px] font-semibold">
                      Opsional • Terkunci
                    </span>
                  </div>

                  {toppingOptions.length > 0 && (
                    <div className="space-y-2">
                      {toppingOptions.map((opt) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.label}
                            onChange={(e) =>
                              handleTitleCaseChange(e, (val) =>
                                handleUpdateToppingLabel(opt.id, val),
                              )
                            }
                            placeholder="Nama topping (mis. Keju Slice)"
                            className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-[#E9E4F5] bg-white text-xs text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                          />
                          <div className="relative w-28 shrink-0 flex items-center">
                            <span className="absolute left-2.5 text-[11px] font-semibold text-[#6B6080] pointer-events-none">
                              +Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={opt.priceDelta}
                              onChange={(e) =>
                                handleUpdateToppingPrice(opt.id, e.target.value)
                              }
                              placeholder="0"
                              className="w-full h-9 pl-9 pr-2.5 rounded-lg border border-[#E9E4F5] bg-white text-xs font-semibold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveToppingOption(opt.id)}
                            aria-label="Hapus opsi topping"
                            className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center transition-colors shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddToppingOption}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Opsi</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] p-3.5 space-y-2.5">
                <p className="text-xs text-[#6B6080]">
                  Menu ini langsung bisa dipesan di kasir tanpa level pedas.
                </p>

                {toppingOptions.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {toppingOptions.map((opt) => (
                      <div key={opt.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt.label}
                          onChange={(e) =>
                            handleTitleCaseChange(e, (val) =>
                              handleUpdateToppingLabel(opt.id, val),
                            )
                          }
                          placeholder="Nama topping / opsi tambahan"
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-[#E9E4F5] bg-white text-xs text-[#1F1633] focus:outline-none focus:border-[#6D28D9]"
                        />
                        <div className="relative w-28 shrink-0 flex items-center">
                          <span className="absolute left-2.5 text-[11px] font-semibold text-[#6B6080] pointer-events-none">
                            +Rp
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={opt.priceDelta}
                            onChange={(e) =>
                              handleUpdateToppingPrice(opt.id, e.target.value)
                            }
                            placeholder="0"
                            className="w-full h-9 pl-9 pr-2.5 rounded-lg border border-[#E9E4F5] bg-white text-xs font-semibold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveToppingOption(opt.id)}
                          aria-label="Hapus opsi"
                          className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center transition-colors shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddToppingOption}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6D28D9] hover:text-[#5B21B6]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Topping / Opsi (Opsional)</span>
                </button>
              </div>
            )}
          </div>

          {/* 5. Toggle Aktif */}
          <div className="flex items-center justify-between gap-3 pt-1 px-3.5 py-2.5 rounded-xl border border-[#E9E4F5] bg-white">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#1F1633]">
                Tampilkan di Layar Kasir (Aktif)
              </p>
              <p className="text-[11px] text-[#6B6080]">
                Nonaktifkan jika menu sedang tidak dijual hari ini.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label="Tampilkan di Layar Kasir"
              onClick={() => setIsActive((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 ${
                isActive ? 'bg-[#6D28D9]' : 'bg-[#E9E4F5]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                  isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[#E9E4F5] bg-white flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-sm font-semibold text-[#1F1633] transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!canSave}
            className="h-10 px-5 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors"
          >
            Simpan Menu
          </button>
        </div>
      </form>
    </div>
  );
}

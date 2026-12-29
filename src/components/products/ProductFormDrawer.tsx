import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Camera, Lock, Plus, ScanBarcode, Trash2, X } from 'lucide-react';
import type { Product, RestockType, VariantGroup } from '../../types/pos';
import type { CategoryItem, CategoryScope } from '../../utils/categoryService';
import { createProduct, updateProduct } from '../../utils/stockService';
import {
  handleTitleCaseChange,
  toTitleCase,
} from '../../utils/textFormat';

interface ProductFormDrawerProps {
  open: boolean;
  product: Product | null;
  categories: CategoryItem[];
  categoryScope?: CategoryScope;
  onClose: () => void;
  onSaved: (updatedProducts: Product[], message: string) => void;
}

interface DraftVariantOption {
  id: string;
  label: string;
  priceDelta: string;
}

interface DraftVariantGroup {
  id: string;
  title: string;
  required: boolean;
  singleSelect: boolean;
  lockedKind?: 'spice' | 'topping';
  options: DraftVariantOption[];
}

const SPICE_LEVEL_OPTIONS = [
  'Tidak Pedas',
  'Sedang',
  'Pedas',
  'Ekstra Pedas',
] as const;

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 400;

function formatThousandsID(val: string | number): string {
  const digits = String(val).replace(/\D/g, '');
  if (!digits) return '';
  return Number(digits).toLocaleString('id-ID');
}

function parseThousandsID(val: string): number {
  return Number(val.replace(/\D/g, '')) || 0;
}

function makeLocalId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyVariantGroup(): DraftVariantGroup {
  return {
    id: makeLocalId('vg'),
    title: '',
    required: false,
    singleSelect: true,
    options: [
      {
        id: makeLocalId('vo'),
        label: '',
        priceDelta: '',
      },
    ],
  };
}

function toDraftVariantGroups(groups?: VariantGroup[]): DraftVariantGroup[] {
  if (!groups || groups.length === 0) return [];
  return groups.map((group) => ({
    id: group.id || makeLocalId('vg'),
    title: group.title,
    required: Boolean(group.required),
    singleSelect: (group.maxSelect ?? 1) === 1,
    options: group.options.map((opt) => ({
      id: opt.id || makeLocalId('vo'),
      label: opt.label,
      priceDelta: opt.priceDelta > 0 ? formatThousandsID(opt.priceDelta) : '',
    })),
  }));
}

function generateAutoSku(categoryName: string): string {
  const letters = categoryName.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const prefix = (letters.slice(0, 3) || 'PRD').padEnd(3, 'X');
  const randomDigits = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${randomDigits}`;
}

function isBurgerKebabCategory(categoryName: string): boolean {
  const normalized = categoryName.trim().toLowerCase();
  return normalized.includes('burger') || normalized.includes('kebab');
}

function shouldAutoEnableVariants(categoryName: string): boolean {
  const normalized = categoryName.trim().toLowerCase();
  if (normalized.includes('bahan')) return false;
  return (
    normalized.includes('makanan') ||
    normalized.includes('burger') ||
    normalized.includes('kebab')
  );
}

function buildBurgerKebabGroups(
  existingGroups?: DraftVariantGroup[],
): DraftVariantGroup[] {
  const source = existingGroups ?? [];
  const existingSpice = source.find(
    (group) =>
      group.lockedKind === 'spice' ||
      group.title.trim().toLowerCase().includes('pedas'),
  );
  const existingTopping = source.find(
    (group) =>
      group.lockedKind === 'topping' ||
      group.title.trim().toLowerCase().includes('topping'),
  );

  const spiceGroup: DraftVariantGroup = {
    id: existingSpice?.id || makeLocalId('vg'),
    title: 'Pilih Level Pedas',
    required: true,
    singleSelect: true,
    lockedKind: 'spice',
    options: SPICE_LEVEL_OPTIONS.map((label) => {
      const matched = existingSpice?.options.find(
        (opt) => opt.label.trim().toLowerCase() === label.toLowerCase(),
      );
      return {
        id: matched?.id || makeLocalId('vo'),
        label,
        priceDelta: '',
      };
    }),
  };

  const toppingGroup: DraftVariantGroup = {
    id: existingTopping?.id || makeLocalId('vg'),
    title: 'Tambah Topping',
    required: false,
    singleSelect: false,
    lockedKind: 'topping',
    options:
      existingTopping && existingTopping.options.length > 0
        ? existingTopping.options.map((opt) => ({ ...opt }))
        : [
            {
              id: makeLocalId('vo'),
              label: '',
              priceDelta: '',
            },
          ],
  };

  const extraGroups: DraftVariantGroup[] = source
    .filter((group) => group !== existingSpice && group !== existingTopping)
    .filter((group) => group.title.trim().length > 0 || hasFilledVariantContent([group]))
    .map((group) => ({
      id: group.id,
      title: group.title,
      required: group.required,
      singleSelect: group.singleSelect,
      options: group.options,
    }));

  return [spiceGroup, toppingGroup, ...extraGroups];
}

function hasFilledVariantContent(groups: DraftVariantGroup[]): boolean {
  return groups.some(
    (group) =>
      group.title.trim().length > 0 ||
      group.options.some(
        (opt) => opt.label.trim().length > 0 || opt.priceDelta.trim().length > 0,
      ),
  );
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_IMAGE_DIMENSION / Math.max(img.width, img.height, 1),
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProductFormDrawer({
  open,
  product,
  categories,
  categoryScope,
  onClose,
  onSaved,
}: ProductFormDrawerProps) {
  const visibleCategories = useMemo(
    () =>
      categoryScope
        ? categories.filter((cat) => (cat.scope ?? 'retail') === categoryScope)
        : categories,
    [categories, categoryScope],
  );
  const isEditMode = product !== null;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [restockType, setRestockType] = useState<RestockType>('box');
  const [sku, setSku] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [price, setPrice] = useState('');
  const [minStock, setMinStock] = useState('5');
  const [stock, setStock] = useState('0');
  const [imageUrl, setImageUrl] = useState('');
  const [hasVariants, setHasVariants] = useState(false);
  const [variantGroups, setVariantGroups] = useState<DraftVariantGroup[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [imageError, setImageError] = useState('');
  const [formError, setFormError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (product) {
      setName(product.name);
      setCategory(product.category);
      setRestockType(product.restockType ?? 'box');
      setSku(product.sku || '');
      setCostPrice(
        product.costPrice && product.costPrice > 0
          ? formatThousandsID(product.costPrice)
          : '',
      );
      setPrice(product.price > 0 ? formatThousandsID(product.price) : '');
      setMinStock(String(product.minStock ?? 5));
      setStock(String(product.stock ?? 0));
      setImageUrl(product.imageUrl ?? '');
      const draftGroups = toDraftVariantGroups(product.variantGroups);
      if (isBurgerKebabCategory(product.category)) {
        setHasVariants(true);
        setVariantGroups(buildBurgerKebabGroups(draftGroups));
      } else {
        setHasVariants(draftGroups.length > 0);
        setVariantGroups(draftGroups);
      }
      setIsActive(product.isActive !== false);
    } else {
      const defaultCategory = visibleCategories[0];
      const initialCategory = defaultCategory?.name || '';
      const burgerKebab = isBurgerKebabCategory(initialCategory);
      const autoEnableVariants = shouldAutoEnableVariants(initialCategory);
      setName('');
      setCategory(initialCategory);
      setRestockType(defaultCategory?.defaultRestockType || 'box');
      setSku('');
      setCostPrice('');
      setPrice('');
      setMinStock('5');
      setStock('0');
      setImageUrl('');
      setHasVariants(burgerKebab || autoEnableVariants);
      setVariantGroups(
        burgerKebab
          ? buildBurgerKebabGroups()
          : autoEnableVariants
            ? [createEmptyVariantGroup()]
            : [],
      );
      setIsActive(true);
    }

    setImageError('');
    setFormError('');
    setIsDragging(false);
  }, [open, product, visibleCategories]);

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

  const hasCurrentCategoryInList = useMemo(
    () =>
      visibleCategories.some(
        (cat) => cat.name.trim().toLowerCase() === category.trim().toLowerCase(),
      ),
    [visibleCategories, category],
  );

  if (!open) return null;

  const isBurgerKebab = isBurgerKebabCategory(category);
  const costNum = parseThousandsID(costPrice);
  const priceNum = parseThousandsID(price);
  const showMargin = priceNum > 0 && costNum > 0;
  const marginValue = showMargin ? ((priceNum - costNum) / priceNum) * 100 : 0;
  const marginPct = marginValue.toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const processSelectedFile = async (file: File | undefined) => {
    if (!file) return;
    setImageError('');

    if (!file.type.startsWith('image/')) {
      setImageError('Format file harus berupa gambar (PNG/JPG/WebP).');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError('Ukuran foto maksimal 2MB.');
      return;
    }

    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch (error) {
      setImageError(
        error instanceof Error ? error.message : 'Gagal memproses foto produk.',
      );
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    void processSelectedFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    void processSelectedFile(file);
  };

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory);
    setFormError('');
    if (!isEditMode) {
      const matched = visibleCategories.find((item) => item.name === nextCategory);
      if (matched) {
        setRestockType(matched.defaultRestockType);
      }
    }

    if (isBurgerKebabCategory(nextCategory)) {
      setHasVariants(true);
      setVariantGroups((prev) => buildBurgerKebabGroups(prev));
      return;
    }

    const unlockedGroups: DraftVariantGroup[] = variantGroups.map((group) => ({
      id: group.id,
      title: group.title,
      required: group.required,
      singleSelect: group.singleSelect,
      options: group.options,
    }));
    const hasOnlyEmptyManualOptions = unlockedGroups.every(
      (group) =>
        (group.title.trim().toLowerCase() === 'pilih level pedas' &&
          group.options.every((opt) => !opt.priceDelta.trim())) ||
        !group.options.some(
          (opt) => opt.label.trim().length > 0 || opt.priceDelta.trim().length > 0,
        ),
    );

    const autoOn = shouldAutoEnableVariants(nextCategory);
    if (autoOn) {
      setHasVariants(true);
      if (!isEditMode && hasOnlyEmptyManualOptions) {
        setVariantGroups([createEmptyVariantGroup()]);
      } else {
        setVariantGroups(
          unlockedGroups.length === 0 ? [createEmptyVariantGroup()] : unlockedGroups,
        );
      }
    } else if (!isEditMode && hasOnlyEmptyManualOptions) {
      setHasVariants(false);
      setVariantGroups([]);
    } else {
      setVariantGroups(unlockedGroups);
    }
  };

  const handleToggleVariants = () => {
    if (isBurgerKebab) return;
    setHasVariants((prev) => {
      const next = !prev;
      if (next && variantGroups.length === 0) {
        setVariantGroups([createEmptyVariantGroup()]);
      }
      return next;
    });
  };

  const handleAddVariantGroup = () => {
    setVariantGroups((prev) => [...prev, createEmptyVariantGroup()]);
  };

  const handleUpdateGroup = (
    groupId: string,
    patch: Partial<Omit<DraftVariantGroup, 'id' | 'options'>>,
  ) => {
    setVariantGroups((prev) =>
      prev.map((group) => (group.id === groupId ? { ...group, ...patch } : group)),
    );
  };

  const handleRemoveGroup = (groupId: string) => {
    setVariantGroups((prev) => prev.filter((group) => group.id !== groupId));
  };

  const handleAddOption = (groupId: string) => {
    setVariantGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              options: [
                ...group.options,
                { id: makeLocalId('vo'), label: '', priceDelta: '' },
              ],
            }
          : group,
      ),
    );
  };

  const handleUpdateOption = (
    groupId: string,
    optionId: string,
    patch: Partial<Omit<DraftVariantOption, 'id'>>,
  ) => {
    setVariantGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              options: group.options.map((opt) =>
                opt.id === optionId ? { ...opt, ...patch } : opt,
              ),
            }
          : group,
      ),
    );
  };

  const handleRemoveOption = (groupId: string, optionId: string) => {
    setVariantGroups((prev) =>
      prev.map((group) =>
        group.id === groupId
          ? {
              ...group,
              options: group.options.filter((opt) => opt.id !== optionId),
            }
          : group,
      ),
    );
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = toTitleCase(name.trim());
    const trimmedCategory = category.trim();

    if (!trimmedName) {
      setFormError('Nama produk wajib diisi.');
      return;
    }
    if (!trimmedCategory) {
      setFormError('Kategori produk wajib dipilih.');
      return;
    }

    const cleanedVariantGroups: VariantGroup[] | undefined = hasVariants
      ? variantGroups
          .map((group): VariantGroup | null => {
            const title = toTitleCase(group.title.trim());
            const options = group.options
              .map((opt) => ({
                id: opt.id,
                label: toTitleCase(opt.label.trim()),
                priceDelta: parseThousandsID(opt.priceDelta),
              }))
              .filter((opt) => opt.label.length > 0);
            if (!title || options.length === 0) return null;
            return {
              id: group.id,
              title,
              required: group.required,
              maxSelect: group.singleSelect ? 1 : undefined,
              defaultOptionId: group.required ? options[0]?.id : undefined,
              options,
            };
          })
          .filter((group): group is VariantGroup => group !== null)
      : undefined;

    const finalVariantGroups =
      cleanedVariantGroups && cleanedVariantGroups.length > 0
        ? cleanedVariantGroups
        : undefined;

    const parsedMinStock = Math.max(0, Math.floor(Number(minStock) || 0));
    const parsedInitialStock = Math.max(0, Math.floor(Number(stock) || 0));

    if (isEditMode && product) {
      const updated = updateProduct(product.id, {
        name: trimmedName,
        category: trimmedCategory,
        sku: sku.trim(),
        costPrice: costNum > 0 ? costNum : undefined,
        price: priceNum,
        minStock: parsedMinStock,
        imageUrl: imageUrl || undefined,
        variantGroups: finalVariantGroups,
        isActive,
        restockType,
      });
      onSaved(updated, `Perubahan pada "${trimmedName}" berhasil disimpan.`);
    } else {
      const updated = createProduct({
        name: trimmedName,
        category: trimmedCategory,
        sku: sku.trim(),
        costPrice: costNum > 0 ? costNum : undefined,
        price: priceNum,
        minStock: parsedMinStock,
        stock: parsedInitialStock,
        imageUrl: imageUrl || undefined,
        variantGroups: finalVariantGroups,
        isActive,
        restockType,
      });
      onSaved(updated, `Produk "${trimmedName}" berhasil ditambahkan.`);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[65] flex justify-end font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] h-full bg-white shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="shrink-0 px-5 py-4 border-b border-[#E9E4F5] flex items-center justify-between gap-3">
          <h2
            id="product-form-drawer-title"
            className="text-base sm:text-lg font-bold text-[#1F1633]"
          >
            {isEditMode ? 'Edit Produk' : 'Tambah Produk Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form produk"
            className="w-8 h-8 rounded-lg text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form
          id="product-form-drawer"
          onSubmit={handleSubmit}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
            {/* 1. Foto Produk */}
            <div>
              <label className="block text-xs font-semibold text-[#1F1633] mb-1.5">
                Foto Produk{' '}
                <span className="font-normal text-[#6B6080]">(opsional)</span>
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileInputChange}
                className="hidden"
              />

              {imageUrl ? (
                <div className="flex items-center gap-3.5 p-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC]">
                  <img
                    src={imageUrl}
                    alt={name || 'Pratinjau foto produk'}
                    className="w-16 h-16 rounded-xl object-cover border border-[#E9E4F5] bg-white shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#1F1633]">
                      Foto siap digunakan
                    </p>
                    <p className="text-[11px] text-[#6B6080] mt-0.5">
                      Otomatis dikompres agar ringan di penyimpanan.
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#E9E4F5] hover:border-[#6D28D9]/40 text-xs font-semibold text-[#6D28D9] transition-colors"
                      >
                        Ganti
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImageUrl('');
                          setImageError('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-[#FECDD3] hover:bg-[#FFF1F2] text-xs font-semibold text-[#BE123C] transition-colors"
                      >
                        Hapus Foto
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-[#6D28D9] bg-[#F3E8FF]/40'
                      : 'border-[#E9E4F5] hover:border-[#6D28D9]/50 bg-[#F8F7FC]/60'
                  }`}
                >
                  <div className="w-10 h-10 rounded-xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center mx-auto mb-2">
                    <Camera className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-semibold text-[#1F1633]">
                    Klik atau tarik foto ke sini
                  </p>
                  <p className="text-[11px] text-[#6B6080] mt-0.5">
                    PNG/JPG maks. 2MB
                  </p>
                </div>
              )}

              {imageError && (
                <p className="text-xs font-medium text-[#BE123C] mt-1.5">
                  {imageError}
                </p>
              )}
            </div>

            {/* 2. Nama Produk */}
            <div>
              <label
                htmlFor="product-form-name"
                className="block text-xs font-semibold text-[#1F1633] mb-1.5"
              >
                Nama Produk <span className="text-[#BE123C]">*</span>
              </label>
              <input
                id="product-form-name"
                type="text"
                value={name}
                onChange={(e) => {
                  handleTitleCaseChange(e, setName);
                  setFormError('');
                }}
                placeholder="Contoh: Tepung Terigu Premium"
                className="w-full h-10 px-3.5 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
              />
            </div>

            {/* 3. Kategori & SKU / Barcode */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="product-form-category"
                  className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                >
                  Kategori <span className="text-[#BE123C]">*</span>
                </label>
                <select
                  id="product-form-category"
                  value={category}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                >
                  {visibleCategories.length === 0 && (
                    <option value="">Belum ada kategori</option>
                  )}
                  {!hasCurrentCategoryInList && category && (
                    <option value={category}>{category}</option>
                  )}
                  {visibleCategories.map((cat) => (
                    <option key={cat.id} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="product-form-sku"
                  className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                >
                  SKU / Barcode
                </label>
                <div className="relative flex items-center">
                  <ScanBarcode className="w-4 h-4 text-[#6B6080] absolute left-3 pointer-events-none" />
                  <input
                    id="product-form-sku"
                    type="text"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="Contoh: TEP-104"
                    className="w-full h-10 pl-9 pr-14 rounded-xl bg-white border border-[#E9E4F5] text-sm text-[#1F1633] tabular-nums placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setSku(generateAutoSku(category))}
                    className="absolute right-1.5 px-2 py-1 rounded-lg bg-[#F3E8FF] hover:bg-[#6D28D9] text-[#6D28D9] hover:text-white text-[11px] font-semibold transition-colors"
                  >
                    Auto
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Harga Modal & Harga Jual */}
            <div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="product-form-cost"
                    className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                  >
                    Harga Modal
                  </label>
                  <div className="flex items-center h-10 rounded-xl bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 overflow-hidden">
                    <span className="px-2.5 h-full flex items-center text-xs font-semibold text-[#6B6080] bg-[#F8F7FC] border-r border-[#E9E4F5] shrink-0">
                      Rp
                    </span>
                    <input
                      id="product-form-cost"
                      type="text"
                      inputMode="numeric"
                      value={costPrice}
                      onChange={(e) => setCostPrice(formatThousandsID(e.target.value))}
                      placeholder="0"
                      className="flex-1 min-w-0 px-3 text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="product-form-price"
                    className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                  >
                    Harga Jual
                  </label>
                  <div className="flex items-center h-10 rounded-xl bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 overflow-hidden">
                    <span className="px-2.5 h-full flex items-center text-xs font-semibold text-[#6B6080] bg-[#F8F7FC] border-r border-[#E9E4F5] shrink-0">
                      Rp
                    </span>
                    <input
                      id="product-form-price"
                      type="text"
                      inputMode="numeric"
                      value={price}
                      onChange={(e) => setPrice(formatThousandsID(e.target.value))}
                      placeholder="0"
                      className="flex-1 min-w-0 px-3 text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {showMargin && (
                <p
                  className={`mt-1.5 text-xs font-semibold tabular-nums ${
                    priceNum >= costNum ? 'text-[#059669]' : 'text-[#BE123C]'
                  }`}
                >
                  Estimasi margin: {marginPct}%
                </p>
              )}
            </div>

            {/* 5. Satuan Jual, Tipe Restok, Min. Stok */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-[#1F1633] mb-1.5">
                  Satuan Jual
                </label>
                <div className="h-10 px-3 rounded-xl bg-[#F8F7FC] border border-[#E9E4F5] text-sm font-semibold text-[#6B6080] cursor-not-allowed flex items-center select-none">
                  pcs
                </div>
              </div>

              <div>
                <label
                  htmlFor="product-form-restock"
                  className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                >
                  Tipe Restok
                </label>
                <select
                  id="product-form-restock"
                  value={restockType}
                  onChange={(e) => setRestockType(e.target.value as RestockType)}
                  className="w-full h-10 px-2.5 rounded-xl bg-white border border-[#E9E4F5] text-xs sm:text-sm text-[#1F1633] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                >
                  <option value="box">Box</option>
                  <option value="karung">Karung</option>
                  <option value="pcs">Satuan</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="product-form-min-stock"
                  className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                >
                  Min. Stok
                </label>
                <input
                  id="product-form-min-stock"
                  type="number"
                  min="0"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#E9E4F5] text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15"
                />
              </div>
            </div>

            {/* 6. Stok Awal (khusus mode Tambah) */}
            {!isEditMode && (
              <div>
                <label
                  htmlFor="product-form-stock"
                  className="block text-xs font-semibold text-[#1F1633] mb-1.5"
                >
                  Stok Awal
                </label>
                <div className="flex items-center h-10 rounded-xl bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 overflow-hidden">
                  <input
                    id="product-form-stock"
                    type="number"
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="flex-1 min-w-0 px-3.5 text-sm font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                  />
                  <span className="px-3 h-full flex items-center text-xs font-semibold text-[#6B6080] bg-[#F8F7FC] border-l border-[#E9E4F5] shrink-0">
                    pcs
                  </span>
                </div>
                <p className="text-[11px] text-[#6B6080] mt-1">
                  Atau biarkan 0 lalu isi lewat menu Catat Stok Masuk.
                </p>
              </div>
            )}

            {/* 7. Toggle Varian / Topping */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-semibold text-[#1F1633]">
                      Produk Memiliki Varian / Topping
                    </p>
                    {isBurgerKebab && (
                      <span className="bg-[#F3E8FF] text-[#6D28D9] text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Otomatis
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B6080]">
                    Aktifkan jika kasir perlu memilih rasa, level, atau topping.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasVariants}
                  aria-label="Produk Memiliki Varian atau Topping"
                  disabled={isBurgerKebab}
                  onClick={handleToggleVariants}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#6D28D9]/30 ${
                    hasVariants ? 'bg-[#6D28D9]' : 'bg-[#E9E4F5]'
                  } ${isBurgerKebab ? 'opacity-80 cursor-not-allowed' : ''}`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                      hasVariants ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {hasVariants && (
                <div className="bg-[#F8F7FC] border border-[#E9E4F5] rounded-xl p-3 space-y-3">
                  {variantGroups.map((group) => {
                    if (group.lockedKind === 'spice') {
                      return (
                        <div
                          key={group.id}
                          className="bg-white border border-[#E9E4F5] rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-[#1F1633]">
                                Pilih Level Pedas
                              </span>
                              <Lock className="w-3 h-3 text-[#6B6080] shrink-0" />
                            </div>
                            <span className="bg-[#F3E8FF] text-[#6D28D9] text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0">
                              Wajib • Pilih 1
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {SPICE_LEVEL_OPTIONS.map((label) => (
                              <span
                                key={label}
                                className="bg-[#F8F7FC] border border-[#E9E4F5] text-[#1F1633] text-xs font-medium px-2.5 py-1 rounded-lg"
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    const isToppingLocked = group.lockedKind === 'topping';

                    return (
                      <div
                        key={group.id}
                        className="bg-white border border-[#E9E4F5] rounded-xl p-3 space-y-2.5"
                      >
                        {isToppingLocked ? (
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-[#1F1633]">
                                Tambah Topping
                              </span>
                              <Lock className="w-3 h-3 text-[#6B6080] shrink-0" />
                            </div>
                            <span className="bg-[#F8F7FC] border border-[#E9E4F5] text-[#6B6080] text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0">
                              Opsional • Terkunci
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={group.title}
                              onChange={(e) =>
                                handleTitleCaseChange(e, (formatted) =>
                                  handleUpdateGroup(group.id, {
                                    title: formatted,
                                  }),
                                )
                              }
                              placeholder="Nama grup (mis. Level Pedas)"
                              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[#F8F7FC] border border-[#E9E4F5] text-xs font-semibold text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#6D28D9]"
                            />
                            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B6080] shrink-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={group.required}
                                onChange={(e) =>
                                  handleUpdateGroup(group.id, {
                                    required: e.target.checked,
                                  })
                                }
                                className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]"
                              />
                              <span>Wajib</span>
                            </label>
                            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6B6080] shrink-0 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={group.singleSelect}
                                onChange={(e) =>
                                  handleUpdateGroup(group.id, {
                                    singleSelect: e.target.checked,
                                  })
                                }
                                className="rounded border-[#E9E4F5] text-[#6D28D9] focus:ring-[#6D28D9]"
                              />
                              <span>Pilih 1</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleRemoveGroup(group.id)}
                              aria-label="Hapus grup varian"
                              className="w-7 h-7 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center shrink-0 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <div className="space-y-1.5">
                          {group.options.map((option) => (
                            <div key={option.id} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={option.label}
                                onChange={(e) =>
                                  handleTitleCaseChange(e, (formatted) =>
                                    handleUpdateOption(group.id, option.id, {
                                      label: formatted,
                                    }),
                                  )
                                }
                                placeholder={
                                  isToppingLocked
                                    ? 'Contoh: Ekstra Keju'
                                    : 'Nama opsi (mis. Keju)'
                                }
                                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white border border-[#E9E4F5] text-xs text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9]"
                              />
                              <div className="flex items-center h-8 w-28 rounded-lg bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] overflow-hidden shrink-0">
                                <span className="px-1.5 h-full flex items-center text-[10px] font-semibold text-[#6B6080] bg-[#F8F7FC] border-r border-[#E9E4F5]">
                                  +Rp
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={option.priceDelta}
                                  onChange={(e) =>
                                    handleUpdateOption(group.id, option.id, {
                                      priceDelta: formatThousandsID(e.target.value),
                                    })
                                  }
                                  placeholder="0"
                                  className="w-full min-w-0 px-2 text-xs font-semibold text-[#1F1633] tabular-nums focus:outline-none"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveOption(group.id, option.id)}
                                aria-label="Hapus opsi varian"
                                className="w-7 h-7 rounded-lg text-[#6B6080] hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center shrink-0 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleAddOption(group.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9] hover:text-[#5B21B6]"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Opsi</span>
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleAddVariantGroup}
                    className="w-full py-2 rounded-xl border border-dashed border-[#6D28D9]/40 bg-white hover:bg-[#F3E8FF]/40 text-xs font-semibold text-[#6D28D9] inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Grup Varian</span>
                  </button>
                </div>
              )}
            </div>

            {/* 8. Toggle Aktif di Kasir */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E9E4F5]">
              <div>
                <p className="text-xs font-semibold text-[#1F1633]">
                  Tampilkan di Layar Kasir (Aktif)
                </p>
                <p className="text-[11px] text-[#6B6080]">
                  Nonaktifkan jika produk sedang tidak dijual sementara.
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

            {formError && (
              <p
                role="alert"
                className="text-xs font-semibold text-[#BE123C] bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3 py-2"
              >
                {formError}
              </p>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 px-5 py-3.5 border-t border-[#E9E4F5] flex items-center justify-end gap-2.5 bg-white">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white border border-[#E9E4F5] hover:bg-[#F8F7FC] text-xs sm:text-sm font-semibold text-[#6B6080] hover:text-[#1F1633] transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
            >
              {isEditMode ? 'Simpan Perubahan' : 'Simpan Produk'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

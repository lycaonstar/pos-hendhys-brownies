import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Clock,
  PackagePlus,
  ScanBarcode,
  Search,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { SupervisorPinModal } from '../components/auth/SupervisorPinModal';
import { CartPanel } from '../components/pos/CartPanel';
import { HeldOrdersModal } from '../components/pos/HeldOrdersModal';
import {
  PaymentModal,
  type PaymentCompletionPayload,
} from '../components/pos/PaymentModal';
import { ReceiptModal } from '../components/pos/ReceiptModal';
import {
  VariantModal,
  type VariantConfirmPayload,
} from '../components/pos/VariantModal';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { ProductCard } from '../components/pos/ProductCard';
import { StockAlertsModal, buildProductAlertItem } from '../components/pos/StockAlertsModal';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { useShift } from '../context/ShiftContext';
import { useToast } from '../context/ToastContext';
import {
  COMPLETED_ORDERS_STORAGE_KEY,
  HELD_ORDERS_STORAGE_KEY,
  type CartItem,
  type CompletedOrder,
  type HeldOrder,
  type OrderType,
  type PaymentMethod,
  type Product,
  type SelectedVariant,
} from '../types/pos';
import {
  CATEGORIES_STORAGE_KEY,
  CATEGORY_COLOR_OPTIONS,
  getCategories,
  type CategoryItem,
} from '../utils/categoryService';
import { formatRupiah } from '../utils/currencyUtils';
import {
  extractOrderSequenceFromInvoice,
  formatOrderId,
  formatOrderNumber,
  formatOrderReference,
  getLocalDateKey,
  getNextAvailableOrderNumber,
  getOrderDisplayLabel,
  reindexUnpaidOrders,
} from '../utils/orderNumber';
import {
  INGREDIENTS_STORAGE_KEY,
  calculateRecipeMetrics,
  deductIngredientsForSale,
  getIngredients,
  type Ingredient,
} from '../utils/ingredientService';
import {
  PRODUCTS_STORAGE_KEY,
  deductStockForSale,
  getProducts,
  isCafeMenuProduct,
} from '../utils/stockService';

function getTodayIndonesian(): string {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());
}

function readHeldOrders(): HeldOrder[] {
  try {
    const raw = window.localStorage.getItem(HELD_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as HeldOrder[]) : [];
  } catch {
    return [];
  }
}

function readCompletedOrders(): CompletedOrder[] {
  try {
    const raw = window.localStorage.getItem(COMPLETED_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CompletedOrder[]) : [];
  } catch {
    return [];
  }
}

function getTotalQtyInCart(items: CartItem[], productId: string): number {
  let sum = 0;
  for (const item of items) {
    if (item.product.id === productId) {
      sum += item.qty;
    }
  }
  return sum;
}

function buildCartKey(
  productId: string,
  selectedVariants?: SelectedVariant[],
  itemNote?: string,
): string {
  const sortedOptionIds = (selectedVariants ?? [])
    .map((v) => v.optionId)
    .sort()
    .join(',');
  const normalizedNote = (itemNote ?? '').trim().toLowerCase();
  if (!sortedOptionIds && !normalizedNote) {
    return productId;
  }
  return `${productId}__${sortedOptionIds}__${normalizedNote}`;
}

export default function CashierPage() {
  const { user } = useAuth();
  const { settings } = useSettings();
  const { activeShift } = useShift();
  const { showToast } = useToast();

  const [products, setProducts] = useState<Product[]>(() => getProducts());
  const [ingredients, setIngredients] = useState<Ingredient[]>(() => getIngredients());
  const [categories, setCategories] = useState<CategoryItem[]>(() => getCategories());
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogMode, setCatalogMode] = useState<'all' | 'retail' | 'cafe'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>('Bawa Pulang');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [discount, setDiscount] = useState(0);
  const [isDiscountAuthModalOpen, setIsDiscountAuthModalOpen] = useState(false);
  const [note, setNote] = useState('');
  const [orderSeq, setOrderSeq] = useState<number>(() =>
    getNextAvailableOrderNumber(getLocalDateKey()),
  );
  const [resumedOrder, setResumedOrder] = useState<{ id: string; invoice: string } | null>(null);
  const [isHeldModalOpen, setIsHeldModalOpen] = useState(false);
  const [isStockAlertsOpen, setIsStockAlertsOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [variantProduct, setVariantProduct] = useState<Product | null>(null);
  const [lastCompletedOrder, setLastCompletedOrder] = useState<CompletedOrder | null>(null);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>(() => readHeldOrders());
  const [pendingResumeOrder, setPendingResumeOrder] = useState<HeldOrder | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const handledResumeIdRef = useRef<string | null>(null);
  const categoryBarRef = useRef<HTMLDivElement | null>(null);
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pillRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const programmaticScrollTimerRef = useRef<number | null>(null);
  const [catScrollState, setCatScrollState] = useState({
    canLeft: false,
    canRight: false,
  });
  const heldOrdersCount = heldOrders.length;

  const todayLabel = useMemo(() => getTodayIndonesian(), []);
  const todayKey = getLocalDateKey();
  const invoiceNumber = resumedOrder?.invoice ?? formatOrderNumber(orderSeq);
  const orderId = resumedOrder?.id ?? formatOrderId(orderSeq, todayKey);

  const alertCount = useMemo(
    () => products.filter((item) => buildProductAlertItem(item) !== null).length,
    [products],
  );

  const displayProducts = useMemo(
    () =>
      products.map((product) => {
        if (!isCafeMenuProduct(product)) return product;
        const metrics = calculateRecipeMetrics(product.recipe, ingredients);
        return {
          ...product,
          stock: metrics.availablePortions,
          unit: 'porsi',
        };
      }),
    [products, ingredients],
  );

  const retailCount = useMemo(
    () => displayProducts.filter((p) => p.isActive !== false && !isCafeMenuProduct(p)).length,
    [displayProducts],
  );

  const cafeCount = useMemo(
    () => displayProducts.filter((p) => p.isActive !== false && isCafeMenuProduct(p)).length,
    [displayProducts],
  );

  const filteredProducts = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return displayProducts.filter((product) => {
      if (product.isActive === false) return false;
      const isCafe = isCafeMenuProduct(product);
      if (catalogMode === 'retail' && isCafe) return false;
      if (catalogMode === 'cafe' && !isCafe) return false;
      if (!keyword) return true;
      return (
        product.name.toLowerCase().includes(keyword) ||
        product.sku.toLowerCase().includes(keyword) ||
        product.category.toLowerCase().includes(keyword)
      );
    });
  }, [displayProducts, catalogMode, searchQuery]);

  const groupedSections = useMemo(() => {
    const categoryMetaByLower = new Map<string, CategoryItem>();
    for (const cat of categories) {
      categoryMetaByLower.set(cat.name.trim().toLowerCase(), cat);
    }

    const bucketMap = new Map<string, { category: string; items: Product[]; dotClass: string }>();

    // Urutkan sesuai urutan resmi kategori
    for (const cat of categories) {
      if (catalogMode === 'retail' && cat.scope === 'cafe') continue;
      if (catalogMode === 'cafe' && cat.scope !== 'cafe') continue;
      const colorOpt = CATEGORY_COLOR_OPTIONS.find((opt) => opt.key === cat.colorKey);
      bucketMap.set(cat.name.trim().toLowerCase(), {
        category: cat.name,
        items: [],
        dotClass: colorOpt?.dotClass ?? 'bg-[#6D28D9]',
      });
    }

    for (const product of filteredProducts) {
      const catName = (product.category || 'Lainnya').trim();
      const lower = catName.toLowerCase();
      let bucket = bucketMap.get(lower);
      if (!bucket) {
        const meta = categoryMetaByLower.get(lower);
        const colorOpt = meta
          ? CATEGORY_COLOR_OPTIONS.find((opt) => opt.key === meta.colorKey)
          : undefined;
        bucket = {
          category: meta?.name ?? catName,
          items: [],
          dotClass: colorOpt?.dotClass ?? 'bg-[#6D28D9]',
        };
        bucketMap.set(lower, bucket);
      }
      bucket.items.push(product);
    }

    return Array.from(bucketMap.values()).filter((section) => section.items.length > 0);
  }, [categories, catalogMode, filteredProducts]);

  const categoryFilters = useMemo(
    () => ['Semua', ...groupedSections.map((section) => section.category)],
    [groupedSections],
  );

  const updateCategoryBarScrollState = useCallback(() => {
    const el = categoryBarRef.current;
    if (!el) return;
    const canLeft = el.scrollLeft > 4;
    const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setCatScrollState((prev) =>
      prev.canLeft === canLeft && prev.canRight === canRight
        ? prev
        : { canLeft, canRight },
    );
  }, []);

  useEffect(() => {
    updateCategoryBarScrollState();
    window.addEventListener('resize', updateCategoryBarScrollState);
    return () => window.removeEventListener('resize', updateCategoryBarScrollState);
  }, [categoryFilters, updateCategoryBarScrollState]);

  useEffect(() => {
    return () => {
      if (programmaticScrollTimerRef.current !== null) {
        window.clearTimeout(programmaticScrollTimerRef.current);
      }
    };
  }, []);

  const handleScrollCategoryBar = (direction: 'left' | 'right') => {
    const el = categoryBarRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -240 : 240,
      behavior: 'smooth',
    });
  };

  const handleCatalogModeChange = (nextMode: 'all' | 'retail' | 'cafe') => {
    setCatalogMode(nextMode);
    setSelectedCategory('Semua');
    catalogScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategoryJump = (category: string) => {
    setSelectedCategory(category);

    if (programmaticScrollTimerRef.current !== null) {
      window.clearTimeout(programmaticScrollTimerRef.current);
    }
    programmaticScrollTimerRef.current = window.setTimeout(() => {
      programmaticScrollTimerRef.current = null;
    }, 600);

    const container = catalogScrollRef.current;
    if (!container) return;

    if (category === 'Semua') {
      container.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const targetEl = sectionRefs.current[category];
    if (!targetEl) return;

    const containerRect = container.getBoundingClientRect();
    const targetRect = targetEl.getBoundingClientRect();
    const nextTop = container.scrollTop + (targetRect.top - containerRect.top) - 4;
    container.scrollTo({ top: Math.max(0, nextTop), behavior: 'smooth' });
  };

  const handleCatalogScroll = () => {
    if (programmaticScrollTimerRef.current !== null) return;
    const container = catalogScrollRef.current;
    if (!container || groupedSections.length === 0) return;

    if (container.scrollTop <= 18) {
      if (selectedCategory !== 'Semua') setSelectedCategory('Semua');
      return;
    }

    const containerTop = container.getBoundingClientRect().top;
    let activeCat = groupedSections[0].category;
    for (const section of groupedSections) {
      const el = sectionRefs.current[section.category];
      if (!el) continue;
      const offsetFromTop = el.getBoundingClientRect().top - containerTop;
      if (offsetFromTop <= 56) {
        activeCat = section.category;
      } else {
        break;
      }
    }

    if (activeCat !== selectedCategory) {
      setSelectedCategory(activeCat);
      pillRefs.current[activeCat]?.scrollIntoView({
        behavior: 'smooth',
        inline: 'nearest',
        block: 'nearest',
      });
    }
  };

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cart) {
      map.set(item.product.id, (map.get(item.product.id) ?? 0) + item.qty);
    }
    return map;
  }, [cart]);

  const totalQty = useMemo(() => cart.reduce((sum, item) => sum + item.qty, 0), [cart]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + (item.unitPrice ?? item.product.price) * item.qty,
        0,
      ),
    [cart],
  );
  const clampedDiscount = Math.min(Math.max(0, discount), subtotal);
  const taxableAmount = Math.max(0, subtotal - clampedDiscount);
  const serviceCharge = settings.serviceChargeEnabled
    ? Math.round((taxableAmount * settings.serviceChargeRate) / 100)
    : 0;
  const tax = settings.taxEnabled
    ? Math.round((taxableAmount * settings.taxRate) / 100)
    : 0;
  const total = taxableAmount + serviceCharge + tax;

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === PRODUCTS_STORAGE_KEY || event.key === null) {
        setProducts(getProducts());
      }
      if (event.key === INGREDIENTS_STORAGE_KEY || event.key === null) {
        setIngredients(getIngredients());
      }
      if (event.key === CATEGORIES_STORAGE_KEY || event.key === null) {
        setCategories(getCategories());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  useEffect(() => {
    if (cart.length === 0 && discount !== 0) {
      setDiscount(0);
    } else if (subtotal < discount) {
      setDiscount(subtotal);
    }
  }, [cart.length, subtotal, discount]);

  const validateCafeIngredientStock = useCallback(
    (targetProduct: Product, addQty: number): string | null => {
      if (!isCafeMenuProduct(targetProduct)) return null;
      if (!targetProduct.recipe || targetProduct.recipe.length === 0) {
        return 'Resep belum diatur';
      }

      const ingMap = new Map<string, Ingredient>();
      for (const ing of ingredients) {
        ingMap.set(ing.id, ing);
      }

      const needed = new Map<string, number>();
      for (const item of cart) {
        if (item.isVoided) continue;
        if (!isCafeMenuProduct(item.product) || !item.product.recipe) continue;
        for (const r of item.product.recipe) {
          needed.set(r.ingredientId, (needed.get(r.ingredientId) ?? 0) + item.qty * r.qty);
        }
      }

      for (const r of targetProduct.recipe) {
        const totalNeed = (needed.get(r.ingredientId) ?? 0) + addQty * r.qty;
        const ing = ingMap.get(r.ingredientId);
        if (!ing) {
          return 'Bahan tidak ditemukan';
        }
        if (totalNeed > ing.stock + 1e-9) {
          return ing.name;
        }
      }

      return null;
    },
    [cart, ingredients],
  );

  const getMaxAddableQty = useCallback(
    (product: Product): number => {
      if (!isCafeMenuProduct(product)) {
        return Math.max(0, product.stock - (cartQtyMap.get(product.id) ?? 0));
      }
      if (!product.recipe || product.recipe.length === 0) return 0;

      const ingMap = new Map<string, Ingredient>();
      for (const ing of ingredients) {
        ingMap.set(ing.id, ing);
      }

      const used = new Map<string, number>();
      for (const item of cart) {
        if (item.isVoided) continue;
        if (!isCafeMenuProduct(item.product) || !item.product.recipe) continue;
        for (const r of item.product.recipe) {
          used.set(r.ingredientId, (used.get(r.ingredientId) ?? 0) + item.qty * r.qty);
        }
      }

      let minCanAdd = Number.POSITIVE_INFINITY;
      for (const r of product.recipe) {
        const ing = ingMap.get(r.ingredientId);
        if (!ing || r.qty <= 0) return 0;
        const remaining = Math.max(0, ing.stock - (used.get(r.ingredientId) ?? 0));
        const canAdd = Math.floor(remaining / r.qty);
        if (canAdd < minCanAdd) minCanAdd = canAdd;
      }

      return Number.isFinite(minCanAdd) ? Math.max(0, minCanAdd) : 0;
    },
    [cart, cartQtyMap, ingredients],
  );

  const handleAddToCart = useCallback(
    (product: Product) => {
      if (isCafeMenuProduct(product)) {
        const limitingIngredient = validateCafeIngredientStock(product, 1);
        if (limitingIngredient) {
          showToast(
            `Stok bahan baku (${limitingIngredient}) tidak cukup untuk menambah menu ini.`,
            'warning',
          );
          return;
        }
      } else {
        if (product.stock <= 0) {
          showToast(`Stok "${product.name}" sedang habis.`, 'warning');
          return;
        }

        const currentQty = cartQtyMap.get(product.id) ?? 0;
        const maxQty = product.stock - currentQty;
        if (maxQty <= 0) {
          showToast(
            `Stok maksimal "${product.name}" tercapai (${product.stock} ${product.unit}).`,
            'warning',
          );
          return;
        }
      }

      if (product.variantGroups && product.variantGroups.length > 0) {
        setVariantProduct(product);
        return;
      }

      const cartKey = product.id;
      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.cartKey === cartKey);
        if (existingIndex === -1) {
          return [...prev, { cartKey, product, qty: 1, unitPrice: product.price }];
        }
        return prev.map((item, idx) =>
          idx === existingIndex ? { ...item, qty: item.qty + 1 } : item,
        );
      });
    },
    [cartQtyMap, showToast, validateCafeIngredientStock],
  );

  const handleConfirmVariant = useCallback(
    ({
      product,
      qty,
      selectedVariants,
      variantSummary,
      itemNote,
      unitPrice,
    }: VariantConfirmPayload) => {
      let safeQty = qty;
      if (isCafeMenuProduct(product)) {
        const limitingIngredient = validateCafeIngredientStock(product, qty);
        if (limitingIngredient) {
          showToast(
            `Stok bahan baku (${limitingIngredient}) tidak cukup untuk menambah menu ini.`,
            'warning',
          );
          setVariantProduct(null);
          return;
        }
      } else {
        const currentTotalQty = getTotalQtyInCart(cart, product.id);
        const remaining = product.stock - currentTotalQty;
        if (remaining <= 0) {
          showToast(
            `Stok maksimal "${product.name}" tercapai (${product.stock} ${product.unit}).`,
            'warning',
          );
          setVariantProduct(null);
          return;
        }
        safeQty = Math.min(qty, remaining);
      }

      const normalizedNote = itemNote.trim();
      const cartKey = buildCartKey(product.id, selectedVariants, normalizedNote);

      setCart((prev) => {
        const existingIndex = prev.findIndex((item) => item.cartKey === cartKey);
        if (existingIndex === -1) {
          return [
            ...prev,
            {
              cartKey,
              product,
              qty: safeQty,
              unitPrice,
              ...(selectedVariants.length > 0 ? { selectedVariants } : {}),
              ...(variantSummary ? { variantSummary } : {}),
              ...(normalizedNote ? { itemNote: normalizedNote } : {}),
            },
          ];
        }
        return prev.map((item, idx) =>
          idx === existingIndex ? { ...item, qty: item.qty + safeQty } : item,
        );
      });

      setVariantProduct(null);
    },
    [cart, showToast, validateCafeIngredientStock],
  );

  const handleUpdateQty = useCallback(
    (cartKey: string, delta: number) => {
      if (delta > 0) {
        const target = cart.find((item) => item.cartKey === cartKey);
        if (target) {
          if (isCafeMenuProduct(target.product)) {
            const limitingIngredient = validateCafeIngredientStock(target.product, delta);
            if (limitingIngredient) {
              showToast(
                `Stok bahan baku (${limitingIngredient}) tidak cukup untuk menambah menu ini.`,
                'warning',
              );
              return;
            }
          } else {
            const totalForProduct = getTotalQtyInCart(cart, target.product.id);
            if (totalForProduct + delta > target.product.stock) {
              showToast(
                `Stok maksimal "${target.product.name}" tercapai (${target.product.stock} ${target.product.unit}).`,
                'warning',
              );
              return;
            }
          }
        }
      }

      setCart((prev) =>
        prev
          .map((item) =>
            item.cartKey === cartKey ? { ...item, qty: item.qty + delta } : item,
          )
          .filter((item) => item.qty > 0),
      );
    },
    [cart, showToast, validateCafeIngredientStock],
  );

  const handleRemoveItem = useCallback((cartKey: string) => {
    setCart((prev) => prev.filter((item) => item.cartKey !== cartKey));
  }, []);

  const handleClearCart = useCallback(() => {
    if (cart.length === 0) return;
    setIsClearConfirmOpen(true);
  }, [cart.length]);

  const handleConfirmClearCart = useCallback(() => {
    setCart([]);
    setDiscount(0);
    setNote('');
    setResumedOrder(null);
    setOrderSeq(getNextAvailableOrderNumber(getLocalDateKey()));
    setIsClearConfirmOpen(false);
  }, []);

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    if (!settings.scannerAutoAdd) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const exactSkuMatch = displayProducts.find(
      (product) =>
        product.isActive !== false &&
        Boolean(product.sku && product.sku.trim() !== '') &&
        product.sku.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (exactSkuMatch) {
      event.preventDefault();
      handleAddToCart(exactSkuMatch);
      setSearchQuery('');
      return;
    }

    if (filteredProducts.length === 1) {
      event.preventDefault();
      handleAddToCart(filteredProducts[0]);
      setSearchQuery('');
    }
  };

  const handleBellClick = () => {
    setIsStockAlertsOpen(true);
  };

  const handleSelectAlertProduct = useCallback((product: Product) => {
    setSelectedCategory('Semua');
    setSearchQuery(product.sku);
    setIsStockAlertsOpen(false);
  }, []);

  const handleHoldOrder = () => {
    if (cart.length === 0) return;

    const heldOrder: HeldOrder = {
      id: orderId,
      invoice: invoiceNumber,
      status: 'held',
      orderType,
      paymentMethod,
      items: cart.map((item) => {
        const { product, qty, cartKey, selectedVariants, variantSummary, itemNote } = item;
        const unitPrice = item.unitPrice ?? product.price;
        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: product.price,
          unitPrice,
          cartKey,
          ...(typeof product.costPrice === 'number' ? { costPrice: product.costPrice } : {}),
          unit: product.unit,
          qty,
          subtotal: unitPrice * qty,
          ...(selectedVariants && selectedVariants.length > 0 ? { selectedVariants } : {}),
          ...(variantSummary ? { variantSummary } : {}),
          ...(itemNote ? { itemNote } : {}),
        };
      }),
      subtotal,
      discount: clampedDiscount,
      ...(serviceCharge > 0 ? { serviceCharge } : {}),
      tax,
      total,
      note: note.trim(),
      cashierName: activeShift?.cashierName ?? user?.displayLabel ?? 'Kasir',
      createdAt: new Date().toISOString(),
    };

    let updatedHeldOrders: HeldOrder[] = [heldOrder];
    try {
      const existing = readHeldOrders();
      updatedHeldOrders = [heldOrder, ...existing];
      window.localStorage.setItem(
        HELD_ORDERS_STORAGE_KEY,
        JSON.stringify(updatedHeldOrders),
      );
    } catch {
      // Abaikan error akses localStorage
    }

    setCart([]);
    setDiscount(0);
    setNote('');
    setResumedOrder(null);
    setHeldOrders(updatedHeldOrders);
    setOrderSeq(getNextAvailableOrderNumber(getLocalDateKey()));
    showToast(`${formatOrderReference(invoiceNumber)} berhasil ditahan.`, 'success');
  };

  const handleOpenHeldModal = () => {
    setHeldOrders(readHeldOrders());
    setIsHeldModalOpen(true);
  };

  const handleResumeHeldOrder = useCallback((order: HeldOrder) => {
    const restoredCart: CartItem[] = order.items.map((item) => {
      const matchedProduct =
        displayProducts.find((p) => p.id === item.productId) ??
        displayProducts.find((p) => p.sku === item.sku);

      const fallbackProduct: Product = matchedProduct ?? {
        id: item.productId,
        sku: item.sku,
        name: item.name,
        category: 'Brownies',
        tagLabel: 'Brownies',
        price: item.price,
        unit: item.unit,
        stock: Math.max(item.qty, 1),
        minStock: 1,
      };

      const unitPrice = item.unitPrice ?? item.price ?? fallbackProduct.price;
      const cartKey =
        item.cartKey ??
        buildCartKey(fallbackProduct.id, item.selectedVariants, item.itemNote);

      return {
        cartKey,
        product: fallbackProduct,
        qty: item.qty,
        unitPrice,
        ...(item.selectedVariants && item.selectedVariants.length > 0
          ? { selectedVariants: item.selectedVariants }
          : {}),
        ...(item.variantSummary ? { variantSummary: item.variantSummary } : {}),
        ...(item.itemNote ? { itemNote: item.itemNote } : {}),
      };
    });

    let remainingOrders: HeldOrder[] = [];
    try {
      const existing = readHeldOrders();
      remainingOrders = existing.filter((entry) =>
        order.id ? entry.id !== order.id : entry.invoice !== order.invoice,
      );
      window.localStorage.setItem(HELD_ORDERS_STORAGE_KEY, JSON.stringify(remainingOrders));
    } catch {
      // Abaikan error akses localStorage
    }

    const activeSeq = extractOrderSequenceFromInvoice(
      order.invoice,
      order.id,
      getLocalDateKey(),
    );
    setCart(restoredCart);
    setOrderType(order.orderType);
    setPaymentMethod(order.paymentMethod);
    setDiscount(order.discount || 0);
    setNote(order.note || '');
    setResumedOrder({ id: order.id || order.invoice, invoice: order.invoice });
    setHeldOrders(remainingOrders);
    setOrderSeq(
      getNextAvailableOrderNumber(getLocalDateKey(), activeSeq > 0 ? activeSeq : undefined),
    );
    setIsHeldModalOpen(false);
    showToast(`${formatOrderReference(order.invoice)} dimuat kembali ke keranjang.`, 'success');
  }, [displayProducts, showToast]);

  useEffect(() => {
    const state = location.state as { resumeOrderId?: string } | null;
    const resumeOrderId = state?.resumeOrderId;
    if (!resumeOrderId || handledResumeIdRef.current === resumeOrderId) return;

    handledResumeIdRef.current = resumeOrderId;
    const storedHeld = readHeldOrders();
    setHeldOrders(storedHeld);

    const matchedOrder = storedHeld.find(
      (entry) => entry.id === resumeOrderId || entry.invoice === resumeOrderId,
    );

    if (matchedOrder) {
      if (cart.length > 0) {
        setPendingResumeOrder(matchedOrder);
      } else {
        handleResumeHeldOrder(matchedOrder);
      }
    }

    navigate('/kasir', { replace: true, state: null });
  }, [location.state, cart.length, handleResumeHeldOrder, navigate]);

  const handleDeleteHeldOrder = (order: HeldOrder) => {
    const cancelledLabel = formatOrderReference(order.invoice);
    const currentDateKey = getLocalDateKey();
    const existing = readHeldOrders();
    const remainingOrders = existing.filter((entry) =>
      order.id ? entry.id !== order.id : entry.invoice !== order.invoice,
    );
    const { heldOrders: reindexedOrders, nextActiveOrderNumber } = reindexUnpaidOrders(
      currentDateKey,
      remainingOrders,
    );

    try {
      window.localStorage.setItem(HELD_ORDERS_STORAGE_KEY, JSON.stringify(reindexedOrders));
    } catch {
      // Abaikan error akses localStorage
    }

    setHeldOrders(reindexedOrders);
    setResumedOrder(null);
    setOrderSeq(nextActiveOrderNumber);
    showToast(`${cancelledLabel} dibatalkan. Nomor antrean otomatis disesuaikan.`, 'success');
  };

  const handlePayNow = () => {
    if (cart.length === 0) return;
    setIsPaymentModalOpen(true);
  };

  const handleCompletePayment = ({
    paymentMethod: paidMethod,
    paidAmount,
    changeAmount,
    referenceNo,
  }: PaymentCompletionPayload) => {
    const nowIso = new Date().toISOString();
    const activeItems = cart.filter((item) => !item.isVoided);
    const actorName = activeShift?.cashierName ?? user?.displayLabel ?? 'Kasir';
    const orderLabel = getOrderDisplayLabel(invoiceNumber);

    const completedOrder: CompletedOrder = {
      id: orderId,
      invoice: invoiceNumber,
      status: 'paid',
      orderType,
      paymentMethod: paidMethod,
      items: cart.map((item) => {
        const { product, qty, cartKey, selectedVariants, variantSummary, itemNote } = item;
        const unitPrice = item.unitPrice ?? product.price;
        const itemCostPrice = isCafeMenuProduct(product)
          ? calculateRecipeMetrics(product.recipe, ingredients).hpp
          : product.costPrice;
        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: product.price,
          unitPrice,
          cartKey,
          ...(typeof itemCostPrice === 'number' ? { costPrice: itemCostPrice } : {}),
          unit: product.unit,
          qty,
          subtotal: unitPrice * qty,
          ...(selectedVariants && selectedVariants.length > 0 ? { selectedVariants } : {}),
          ...(variantSummary ? { variantSummary } : {}),
          ...(itemNote ? { itemNote } : {}),
        };
      }),
      subtotal,
      discount: clampedDiscount,
      ...(serviceCharge > 0 ? { serviceCharge } : {}),
      tax,
      total,
      paidAmount,
      changeAmount,
      ...(referenceNo ? { referenceNo } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
      cashierName: actorName,
      createdAt: nowIso,
      paidAt: nowIso,
      ...(activeShift?.id ? { shiftId: activeShift.id } : {}),
    };

    try {
      const existing = readCompletedOrders();
      window.localStorage.setItem(
        COMPLETED_ORDERS_STORAGE_KEY,
        JSON.stringify([completedOrder, ...existing]),
      );
    } catch {
      // Abaikan error akses localStorage
    }

    const updatedProducts = deductStockForSale(
      activeItems.map((item) => ({ productId: item.product.id, qty: item.qty })),
      orderLabel,
      actorName,
    );

    const ingredientUsages: Array<{ ingredientId: string; qty: number }> = [];
    for (const item of activeItems) {
      if (!isCafeMenuProduct(item.product) || !item.product.recipe) continue;
      for (const recipeItem of item.product.recipe) {
        ingredientUsages.push({
          ingredientId: recipeItem.ingredientId,
          qty: item.qty * recipeItem.qty,
        });
      }
    }
    if (ingredientUsages.length > 0) {
      deductIngredientsForSale(ingredientUsages, orderLabel, actorName);
    }

    setProducts(updatedProducts);
    setIngredients(getIngredients());

    setIsPaymentModalOpen(false);
    setCart([]);
    setDiscount(0);
    setNote('');
    setPaymentMethod('Tunai');
    setResumedOrder(null);
    setOrderSeq(getNextAvailableOrderNumber(getLocalDateKey()));
    setLastCompletedOrder(completedOrder);
    showToast(`${formatOrderReference(invoiceNumber)} lunas (${paidMethod}).`, 'success');
  };

  const shiftLabel = activeShift?.shiftName ?? 'Shift Belum Aktif';

  return (
    <div className="flex-1 flex flex-col lg:flex-row lg:h-dvh lg:overflow-hidden min-w-0 font-sans">
      {/* Area Katalog Kiri/Tengah */}
      <section
        aria-label="Katalog produk"
        className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#F8F7FC]"
      >
        {/* Header Lokal */}
        <header className="px-4 sm:px-5 lg:px-6 pt-4 sm:pt-5 lg:pt-6 pb-3 flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
          <div className="flex items-center justify-between sm:justify-start gap-3 shrink-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight">
                Kasir POS
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3E8FF] border border-[#E9E4F5] text-[11.5px] font-semibold text-[#5B21B6]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    activeShift ? 'bg-[#10B981]' : 'bg-[#D97706]'
                  }`}
                />
                <span>
                  {shiftLabel} • {todayLabel}
                </span>
              </span>
            </div>

            <div className="sm:hidden flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenHeldModal}
                aria-label="Lihat pesanan ditahan"
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-full bg-white border border-[#E9E4F5] text-xs font-semibold text-[#1F1633] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
              >
                <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
                <span>Ditahan</span>
                {heldOrdersCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums">
                    {heldOrdersCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={handleBellClick}
                aria-label="Notifikasi stok tipis dan expired"
                className="relative w-10 h-10 rounded-full bg-white border border-[#E9E4F5] flex items-center justify-center text-[#5B21B6] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
              >
                <Bell className="w-[18px] h-[18px]" />
                {alertCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm ring-2 ring-[#F8F7FC]">
                    {alertCount > 99 ? '99+' : alertCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Search Bar, Stok Masuk, Ditahan & Bell */}
          <div className="flex-1 flex items-center gap-2 min-w-0 sm:max-w-2xl sm:ml-auto">
            <div className="flex-1 flex items-center gap-2 h-10 px-3.5 rounded-full bg-white border border-[#E9E4F5] focus-within:border-[#6D28D9] focus-within:ring-2 focus-within:ring-[#6D28D9]/15 shadow-xs transition-all">
              <Search className="w-4 h-4 text-[#6B6080] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Scan barcode retail atau cari menu cafe..."
                aria-label="Cari produk atau scan barcode"
                className="flex-1 min-w-0 bg-transparent text-sm text-[#1F1633] placeholder:text-[#6B6080]/80 focus:outline-none"
              />
              <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3E8FF] text-[#6D28D9] text-[10.5px] font-semibold shrink-0">
                <ScanBarcode className="w-3 h-3" />
                <span>Siap Scan</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate('/produk-kasir')}
              title="Input barang masuk retail atau bahan dapur"
              className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-[#260D4E] hover:bg-[#36156E] border border-[#D8B36A]/45 text-[#F4D996] text-xs font-semibold shadow-sm transition-colors shrink-0 whitespace-nowrap"
            >
              <PackagePlus className="w-3.5 h-3.5" />
              <span>Stok Masuk</span>
            </button>

            <button
              type="button"
              onClick={handleOpenHeldModal}
              aria-label="Lihat pesanan ditahan"
              className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-white border border-[#E9E4F5] text-xs font-semibold text-[#1F1633] hover:bg-[#F3E8FF]/60 transition-colors shrink-0 whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5 text-[#6D28D9]" />
              <span>Ditahan</span>
              {heldOrdersCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white text-[10.5px] font-bold inline-flex items-center justify-center tabular-nums">
                  {heldOrdersCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleBellClick}
              aria-label="Notifikasi stok tipis dan expired"
              title="Cek produk stok tipis dan expired"
              className="hidden sm:flex relative w-10 h-10 rounded-full bg-white border border-[#E9E4F5] items-center justify-center text-[#5B21B6] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
            >
              <Bell className="w-[18px] h-[18px]" />
              {alertCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm ring-2 ring-[#F8F7FC]">
                  {alertCount > 99 ? '99+' : alertCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Switcher Jalur Penjualan (Semua / Retail Scan / Menu Cafe) */}
        <div className="px-4 sm:px-6 pb-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="inline-flex items-center p-1 rounded-2xl bg-white border border-[#E9E4F5] shadow-xs">
            <button
              type="button"
              onClick={() => handleCatalogModeChange('all')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                catalogMode === 'all'
                  ? 'bg-[#260D4E] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#D8B36A]" />
              <span>Semua</span>
              <span className="opacity-75 tabular-nums">({retailCount + cafeCount})</span>
            </button>
            <button
              type="button"
              onClick={() => handleCatalogModeChange('retail')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                catalogMode === 'retail'
                  ? 'bg-[#6D28D9] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              <ScanBarcode className="w-3.5 h-3.5" />
              <span>Retail · Scan</span>
              <span className="opacity-75 tabular-nums">({retailCount})</span>
            </button>
            <button
              type="button"
              onClick={() => handleCatalogModeChange('cafe')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                catalogMode === 'cafe'
                  ? 'bg-[#B45309] text-white shadow-sm'
                  : 'text-[#6B6080] hover:text-[#1F1633]'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>Cafe · Dapur</span>
              <span className="opacity-75 tabular-nums">({cafeCount})</span>
            </button>
          </div>
        </div>

        {/* Navigasi Cepat Kategori (Tombol < > Tanpa Batang Scroll) */}
        <div className="px-4 sm:px-6 pb-3 flex items-center gap-1.5 shrink-0">
          {catScrollState.canLeft && (
            <button
              type="button"
              onClick={() => handleScrollCategoryBar('left')}
              aria-label="Geser kategori ke kiri"
              className="w-8 h-8 rounded-full bg-white border border-[#E9E4F5] hover:border-[#6D28D9]/50 hover:bg-[#F3E8FF]/60 text-[#5B21B6] flex items-center justify-center shadow-xs transition-all shrink-0 active:scale-95"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          <div
            ref={categoryBarRef}
            onScroll={updateCategoryBarScrollState}
            className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth py-0.5"
          >
            {categoryFilters.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  ref={(el) => {
                    pillRefs.current[category] = el;
                  }}
                  type="button"
                  onClick={() => handleSelectCategoryJump(category)}
                  className={`px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap transition-all duration-150 shrink-0 ${
                    active
                      ? 'bg-[#6D28D9] text-white shadow-sm ring-1 ring-[#D8B36A]/45'
                      : 'bg-white text-[#6B6080] border border-[#E9E4F5] hover:border-[#6D28D9]/40 hover:text-[#5B21B6]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {catScrollState.canRight && (
            <button
              type="button"
              onClick={() => handleScrollCategoryBar('right')}
              aria-label="Geser kategori ke kanan"
              className="w-8 h-8 rounded-full bg-white border border-[#E9E4F5] hover:border-[#6D28D9]/50 hover:bg-[#F3E8FF]/60 text-[#5B21B6] flex items-center justify-center shadow-xs transition-all shrink-0 active:scale-95"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Katalog Produk Berseksi Pembatas Kategori Mewah */}
        <div
          ref={catalogScrollRef}
          onScroll={handleCatalogScroll}
          className="flex-1 overflow-y-auto px-4 sm:px-6 pb-8 scroll-smooth"
        >
          {groupedSections.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center bg-white/60 rounded-2xl border border-dashed border-[#E9E4F5] p-8">
              <p className="text-sm font-semibold text-[#1F1633]">Produk tidak ditemukan</p>
              <p className="text-xs text-[#6B6080] mt-1">
                Coba kata kunci lain atau pilih mode &ldquo;Semua&rdquo;.
              </p>
            </div>
          ) : (
            <div className="space-y-7">
              {groupedSections.map((section) => (
                <section
                  key={section.category}
                  ref={(el) => {
                    sectionRefs.current[section.category] = el as HTMLDivElement | null;
                  }}
                  aria-label={`Kategori ${section.category}`}
                  className="scroll-mt-2"
                >
                  {/* Pembatas Kategori Mewah Membentang Sampai Ujung */}
                  <div className="flex items-center gap-3 mb-3.5">
                    <div className="inline-flex items-center gap-2 shrink-0">
                      <span className={`w-2 h-2 rounded-full ${section.dotClass}`} />
                      <h2 className="text-sm font-bold text-[#260D4E] tracking-tight">
                        {section.category}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#E9E4F5] text-[10.5px] font-semibold text-[#6B6080] tabular-nums">
                        {section.items.length}
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="flex-1 h-px bg-gradient-to-r from-[#D8B36A]/75 via-[#E9E4F5] to-transparent"
                    />
                  </div>

                  {/* Grid Kartu Produk Kategori Ini */}
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
                    {section.items.map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        cartQty={cartQtyMap.get(product.id) ?? 0}
                        onAdd={handleAddToCart}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Panel Keranjang Kanan */}
      <CartPanel
        invoiceNumber={invoiceNumber}
        items={cart}
        orderType={orderType}
        discount={clampedDiscount}
        note={note}
        subtotal={subtotal}
        serviceCharge={serviceCharge}
        tax={tax}
        total={total}
        onRequestDiscountAuth={() => setIsDiscountAuthModalOpen(true)}
        onOrderTypeChange={setOrderType}
        onDiscountChange={setDiscount}
        onNoteChange={setNote}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={handleClearCart}
        onHoldOrder={handleHoldOrder}
        onPayNow={handlePayNow}
      />

      <PaymentModal
        isOpen={isPaymentModalOpen}
        orderLabel={invoiceNumber}
        orderType={orderType}
        totalQty={totalQty}
        subtotal={subtotal}
        discount={clampedDiscount}
        serviceCharge={serviceCharge}
        tax={tax}
        totalAmount={total}
        onClose={() => setIsPaymentModalOpen(false)}
        onCompletePayment={handleCompletePayment}
      />

      <VariantModal
        open={variantProduct !== null}
        product={variantProduct}
        maxQty={variantProduct ? getMaxAddableQty(variantProduct) : 0}
        onClose={() => setVariantProduct(null)}
        onConfirm={handleConfirmVariant}
      />

      <ReceiptModal
        open={lastCompletedOrder !== null}
        order={lastCompletedOrder}
        onClose={() => setLastCompletedOrder(null)}
        closeAfterPrint={true}
        printLabel="Cetak Struk"
      />

      <HeldOrdersModal
        isOpen={isHeldModalOpen}
        heldOrders={heldOrders}
        hasActiveCartItems={cart.length > 0}
        onClose={() => setIsHeldModalOpen(false)}
        onResume={handleResumeHeldOrder}
        onDelete={handleDeleteHeldOrder}
      />

      <StockAlertsModal
        isOpen={isStockAlertsOpen}
        products={products}
        onClose={() => setIsStockAlertsOpen(false)}
        onSelectProduct={handleSelectAlertProduct}
      />

      <ConfirmModal
        open={isClearConfirmOpen}
        variant="danger"
        title="Kosongkan Keranjang?"
        description="Semua item di keranjang saat ini akan dihapus."
        confirmLabel="Ya, Kosongkan"
        onConfirm={handleConfirmClearCart}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <ConfirmModal
        open={pendingResumeOrder !== null}
        variant="primary"
        title="Ganti Keranjang Aktif?"
        description={`Keranjang saat ini masih berisi item. Muat ${
          pendingResumeOrder ? formatOrderReference(pendingResumeOrder.invoice) : 'pesanan ini'
        } dan ganti isi keranjang?`}
        confirmLabel="Ya, Lanjutkan"
        onConfirm={() => {
          if (pendingResumeOrder) {
            handleResumeHeldOrder(pendingResumeOrder);
          }
          setPendingResumeOrder(null);
        }}
        onCancel={() => setPendingResumeOrder(null)}
      />

      <SupervisorPinModal
        open={isDiscountAuthModalOpen}
        requestType="discount"
        orderId={orderId}
        orderLabel={getOrderDisplayLabel(invoiceNumber)}
        orderTotal={subtotal}
        subtitle={`Ajukan nominal diskon untuk ${getOrderDisplayLabel(invoiceNumber)}. Diskon berlaku setelah disetujui Supervisor.`}
        requireReason={false}
        requireAmount={true}
        maxAmount={subtotal}
        skipPin={user?.role === 'supervisor' || !settings.requireSupervisorPinForDiscount}
        confirmLabel={
          user?.role === 'supervisor' || !settings.requireSupervisorPinForDiscount
            ? 'Terapkan Diskon'
            : 'Kirim Permintaan Diskon'
        }
        onConfirm={({ approvedAmount }) => {
          const finalDiscount = Math.min(Math.max(0, approvedAmount ?? 0), subtotal);
          setDiscount(finalDiscount);
          setIsDiscountAuthModalOpen(false);
          showToast(
            `Diskon ${formatRupiah(finalDiscount)} disetujui Supervisor.`,
            'success',
          );
        }}
        onCancel={() => setIsDiscountAuthModalOpen(false)}
      />
    </div>
  );
}

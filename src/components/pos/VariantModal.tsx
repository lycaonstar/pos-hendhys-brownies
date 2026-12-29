import { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import {
  CATEGORY_TAG_STYLES,
  type Product,
  type SelectedVariant,
  type VariantGroup,
} from '../../types/pos';
import { formatRupiah } from '../../utils/currencyUtils';
import { handleTitleCaseChange, toTitleCase } from '../../utils/textFormat';
import { ProductPlaceholder } from './ProductPlaceholder';

export interface VariantConfirmPayload {
  product: Product;
  qty: number;
  selectedVariants: SelectedVariant[];
  variantSummary: string;
  itemNote: string;
  unitPrice: number;
}

interface VariantModalProps {
  open: boolean;
  product: Product | null;
  maxQty: number;
  onClose: () => void;
  onConfirm: (payload: VariantConfirmPayload) => void;
}

function buildInitialSelections(product: Product): Record<string, string[]> {
  const initial: Record<string, string[]> = {};
  for (const group of product.variantGroups ?? []) {
    if (
      group.required &&
      group.defaultOptionId &&
      group.options.some((opt) => opt.id === group.defaultOptionId)
    ) {
      initial[group.id] = [group.defaultOptionId];
    } else {
      initial[group.id] = [];
    }
  }
  return initial;
}

export function VariantModal({
  open,
  product,
  maxQty,
  onClose,
  onConfirm,
}: VariantModalProps) {
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [itemNote, setItemNote] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!open || !product) return;
    setSelections(buildInitialSelections(product));
    setItemNote('');
    setQty(1);
  }, [open, product]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const groups: VariantGroup[] = product?.variantGroups ?? [];

  const selectedVariants = useMemo<SelectedVariant[]>(() => {
    if (!product) return [];
    const list: SelectedVariant[] = [];
    for (const group of groups) {
      const pickedIds = selections[group.id] ?? [];
      for (const option of group.options) {
        if (pickedIds.includes(option.id)) {
          list.push({
            groupId: group.id,
            groupTitle: group.title,
            optionId: option.id,
            label: option.label,
            priceDelta: option.priceDelta,
          });
        }
      }
    }
    return list;
  }, [product, groups, selections]);

  const unitPrice = useMemo(() => {
    if (!product) return 0;
    const deltaSum = selectedVariants.reduce((sum, item) => sum + item.priceDelta, 0);
    return product.price + deltaSum;
  }, [product, selectedVariants]);

  const missingRequired = useMemo(() => {
    return groups.some((group) => {
      if (!group.required) return false;
      const pickedIds = selections[group.id] ?? [];
      return pickedIds.length === 0;
    });
  }, [groups, selections]);

  if (!open || !product) return null;

  const safeMaxQty = Math.max(1, maxQty);
  const clampedQty = Math.min(Math.max(1, qty), safeMaxQty);
  const canConfirm = maxQty > 0 && !missingRequired;
  const totalPrice = unitPrice * clampedQty;

  const handleToggleOption = (group: VariantGroup, optionId: string) => {
    setSelections((prev) => {
      const current = prev[group.id] ?? [];
      if (group.maxSelect === 1) {
        if (current.includes(optionId)) {
          if (group.required) return prev;
          return { ...prev, [group.id]: [] };
        }
        return { ...prev, [group.id]: [optionId] };
      }

      if (current.includes(optionId)) {
        return {
          ...prev,
          [group.id]: current.filter((id) => id !== optionId),
        };
      }

      if (typeof group.maxSelect === 'number' && current.length >= group.maxSelect) {
        return prev;
      }

      return { ...prev, [group.id]: [...current, optionId] };
    });
  };

  const handleSubmit = () => {
    if (!canConfirm) return;
    const variantSummary = selectedVariants.map((item) => item.label).join(', ');
    onConfirm({
      product,
      qty: clampedQty,
      selectedVariants,
      variantSummary,
      itemNote: toTitleCase(itemNote.trim()),
      unitPrice,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="variant-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-[#1F1633]/50 backdrop-blur-sm flex items-center justify-center p-4 font-sans"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="bg-white max-w-[480px] w-full max-h-[90dvh] rounded-[20px] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[#E9E4F5] flex items-start gap-3.5 shrink-0">
          <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E9E4F5] shrink-0">
            <ProductPlaceholder
              name={product.name}
              category={product.category}
              imageUrl={product.imageUrl}
              size="thumb"
            />
          </div>

          <div className="flex-1 min-w-0">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold leading-tight ${CATEGORY_TAG_STYLES[product.category]}`}
            >
              {product.tagLabel}
            </span>
            <h2
              id="variant-modal-title"
              className="mt-1 text-base font-bold text-[#1F1633] leading-snug"
            >
              {product.name}
            </h2>
            <p className="mt-0.5 text-sm font-semibold text-[#6D28D9] tabular-nums">
              {formatRupiah(product.price)}
              <span className="text-xs font-medium text-[#6B6080] ml-1">/{product.unit}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pilihan varian"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/60 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-6 py-4 space-y-5 flex-1">
          {groups.map((group) => {
            const pickedIds = selections[group.id] ?? [];
            const isSingle = group.maxSelect === 1;

            return (
              <section key={group.id} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#1F1633]">{group.title}</h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
                      group.required
                        ? 'bg-[#F3E8FF] text-[#6D28D9]'
                        : 'bg-[#F8F7FC] text-[#6B6080] border border-[#E9E4F5]'
                    }`}
                  >
                    {isSingle
                      ? group.required
                        ? 'Wajib • Pilih 1'
                        : 'Opsional • Pilih 1'
                      : 'Opsional'}
                  </span>
                </div>

                {isSingle ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {group.options.map((option) => {
                      const active = pickedIds.includes(option.id);
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleToggleOption(group, option.id)}
                          aria-pressed={active}
                          className={`px-2.5 py-2.5 rounded-xl border text-xs leading-tight text-center transition-colors ${
                            active
                              ? 'border-[#6D28D9] bg-[#F3E8FF] text-[#6D28D9] font-semibold'
                              : 'border-[#E9E4F5] bg-white text-[#1F1633] font-medium hover:border-[#6D28D9]/40'
                          }`}
                        >
                          {option.label}
                          {option.priceDelta > 0 && (
                            <span className="block mt-0.5 text-[10.5px] tabular-nums opacity-85">
                              +{formatRupiah(option.priceDelta)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E9E4F5] divide-y divide-[#E9E4F5] overflow-hidden">
                    {group.options.map((option) => {
                      const active = pickedIds.includes(option.id);
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => handleToggleOption(group, option.id)}
                          aria-pressed={active}
                          className={`w-full px-3.5 py-3 flex items-center gap-3 text-left transition-colors ${
                            active ? 'bg-[#F3E8FF]/40' : 'bg-white hover:bg-[#F8F7FC]'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                              active
                                ? 'bg-[#6D28D9] border-[#6D28D9] text-white'
                                : 'bg-white border-[#D6CEE8]'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" strokeWidth={3} />}
                          </span>

                          <span
                            className={`flex-1 min-w-0 text-[13px] ${
                              active
                                ? 'font-semibold text-[#1F1633]'
                                : 'font-medium text-[#1F1633]'
                            }`}
                          >
                            {option.label}
                          </span>

                          {option.priceDelta > 0 && (
                            <span
                              className={`text-xs font-semibold tabular-nums shrink-0 ${
                                active ? 'text-[#6D28D9]' : 'text-[#6B6080]'
                              }`}
                            >
                              +{formatRupiah(option.priceDelta)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}

          {/* Catatan Khusus */}
          <section className="space-y-2">
            <label
              htmlFor="variant-item-note"
              className="block text-sm font-bold text-[#1F1633]"
            >
              Catatan Khusus
            </label>
            <input
              id="variant-item-note"
              type="text"
              value={itemNote}
              onChange={(event) => handleTitleCaseChange(event, setItemNote)}
              placeholder="Contoh: Tanpa bawang, saus dipisah..."
              className="w-full rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] px-3.5 py-2.5 text-sm text-[#1F1633] placeholder:text-[#6B6080]/75 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition-all"
            />
          </section>
        </div>

        {/* Footer Sticky */}
        <div className="px-6 py-4 border-t border-[#E9E4F5] flex items-center gap-3 bg-white shrink-0">
          <div className="inline-flex items-center rounded-xl border border-[#E9E4F5] bg-white p-1 shrink-0">
            <button
              type="button"
              onClick={() => setQty((prev) => Math.max(1, prev - 1))}
              disabled={clampedQty <= 1}
              aria-label="Kurangi jumlah"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5B21B6] hover:bg-[#F3E8FF] disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="min-w-[28px] text-center text-sm font-bold text-[#1F1633] tabular-nums">
              {clampedQty}
            </span>
            <button
              type="button"
              onClick={() => setQty((prev) => Math.min(safeMaxQty, prev + 1))}
              disabled={clampedQty >= safeMaxQty}
              aria-label="Tambah jumlah"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[#5B21B6] hover:bg-[#F3E8FF] disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canConfirm}
            className="flex-1 py-3 px-4 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-bold shadow-[0_8px_18px_-6px_rgba(109,40,217,0.45)] disabled:opacity-45 disabled:pointer-events-none transition-colors whitespace-nowrap tabular-nums"
          >
            Tambah ke Pesanan • {formatRupiah(totalPrice)}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  ChefHat,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  deleteIngredient,
  formatUnitCost,
  getIngredientGroupBadgeClass,
  getIngredientMutations,
  getIngredients,
  getIngredientStatus,
  INGREDIENT_GROUPS,
  type Ingredient,
  type IngredientGroup,
  type IngredientMutation,
  type IngredientMutationType,
} from '../../utils/ingredientService';
import { getExpiryTier } from '../../utils/stockService';
import { handleTitleCaseChange } from '../../utils/textFormat';
import { ConfirmModal } from '../ui/ConfirmModal';
import { IngredientEditModal } from './IngredientEditModal';
import {
  IngredientStockInModal,
  type IngredientStockInSavedPayload,
} from './IngredientStockInModal';
import {
  IngredientWasteModal,
  type IngredientWasteSavedPayload,
} from './IngredientWasteModal';

export interface IngredientsViewProps {
  onBack: () => void;
  onCountChange?: (count: number) => void;
}

type ActiveTab = 'stock' | 'mutations';
type GroupFilter = 'all' | IngredientGroup;
type MutationTypeFilter = 'all' | IngredientMutationType;

function formatExpiryDate(expiredAt?: string): string {
  if (!expiredAt) return '-';
  const trimmed = expiredAt.trim();
  if (!trimmed) return '-';

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  const parsed = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) return '-';

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

function formatMutationTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '-';
  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
  }).format(parsed);
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  return `${datePart}, ${hh}:${mm}`;
}

export function IngredientsView({ onBack, onCountChange }: IngredientsViewProps) {
  const { showToast } = useToast();

  const [ingredients, setIngredients] = useState<Ingredient[]>(() => getIngredients());
  const [mutations, setMutations] = useState<IngredientMutation[]>(() =>
    getIngredientMutations(),
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>('stock');
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [mutationTypeFilter, setMutationTypeFilter] =
    useState<MutationTypeFilter>('all');

  // Modals
  const [isStockInOpen, setIsStockInOpen] = useState(false);
  const [stockInInitialId, setStockInInitialId] = useState<string | null>(null);
  const [isWasteOpen, setIsWasteOpen] = useState(false);
  const [wasteInitialId, setWasteInitialId] = useState<string | null>(null);
  const [editingIngredient, setEditingIngredient] = useState<Ingredient | null>(null);
  const [deletingIngredient, setDeletingIngredient] = useState<Ingredient | null>(
    null,
  );
  const [previewProofMutation, setPreviewProofMutation] =
    useState<IngredientMutation | null>(null);

  useEffect(() => {
    if (!previewProofMutation) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewProofMutation(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewProofMutation]);

  const hasAvailableStock = useMemo(
    () => ingredients.some((item) => item.stock > 0),
    [ingredients],
  );

  const syncFromStorage = () => {
    const nextIngredients = getIngredients();
    const nextMutations = getIngredientMutations();
    setIngredients(nextIngredients);
    setMutations(nextMutations);
    onCountChange?.(nextIngredients.length);
  };

  const filteredIngredients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (groupFilter !== 'all' && item.group !== groupFilter) return false;
      if (q) {
        const matchName = item.name.toLowerCase().includes(q);
        const matchGroup = item.group.toLowerCase().includes(q);
        if (!matchName && !matchGroup) return false;
      }
      return true;
    });
  }, [ingredients, groupFilter, searchQuery]);

  const filteredMutations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mutations.filter((mut) => {
      if (mutationTypeFilter !== 'all' && mut.type !== mutationTypeFilter) {
        return false;
      }
      if (q) {
        const matchName = mut.ingredientName.toLowerCase().includes(q);
        const matchReason = (mut.reason ?? '').toLowerCase().includes(q);
        const matchNote = (mut.note ?? '').toLowerCase().includes(q);
        const matchActor = mut.actorName.toLowerCase().includes(q);
        if (!matchName && !matchReason && !matchNote && !matchActor) return false;
      }
      return true;
    });
  }, [mutations, mutationTypeFilter, searchQuery]);

  const handleOpenStockIn = (ingredientId: string | null = null) => {
    setStockInInitialId(ingredientId);
    setIsStockInOpen(true);
  };

  const handleOpenWaste = (ingredientId: string | null = null) => {
    setWasteInitialId(ingredientId);
    setIsWasteOpen(true);
  };

  const handleStockInSaved = ({
    ingredient,
    addedQty,
    isNew,
  }: IngredientStockInSavedPayload) => {
    syncFromStorage();
    setIsStockInOpen(false);
    setStockInInitialId(null);
    showToast(
      isNew
        ? `Bahan "${ingredient.name}" (+${addedQty.toLocaleString('id-ID')} ${ingredient.unit}) berhasil ditambahkan.`
        : `Stok "${ingredient.name}" bertambah +${addedQty.toLocaleString('id-ID')} ${ingredient.unit}.`,
      'success',
    );
  };

  const handleWasteSaved = ({
    ingredient,
    wastedQty,
    reason,
  }: IngredientWasteSavedPayload) => {
    syncFromStorage();
    setIsWasteOpen(false);
    setWasteInitialId(null);
    showToast(
      `Waste "${ingredient.name}" (-${wastedQty.toLocaleString('id-ID')} ${ingredient.unit}, ${reason}) tercatat.`,
      'warning',
    );
  };

  const handleEditSaved = (updated: Ingredient) => {
    syncFromStorage();
    setEditingIngredient(null);
    showToast(`Info bahan "${updated.name}" berhasil diperbarui.`, 'success');
  };

  const handleConfirmDelete = () => {
    if (!deletingIngredient) return;
    const targetName = deletingIngredient.name;
    const nextList = deleteIngredient(deletingIngredient.id);
    setIngredients(nextList);
    onCountChange?.(nextList.length);
    setDeletingIngredient(null);
    showToast(`Bahan "${targetName}" berhasil dihapus.`, 'success');
  };

  return (
    <>
      {/* Header */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke menu Produk"
            className="w-10 h-10 rounded-xl border border-[#E9E4F5] bg-white text-[#1F1633] hover:border-[#6D28D9] hover:text-[#6D28D9] hover:bg-[#F3E8FF]/50 flex items-center justify-center transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl lg:text-2xl font-bold text-[#1F1633] tracking-tight leading-tight truncate">
              Bahan Masakan &amp; Minuman
            </h1>
            <p className="mt-0.5 text-xs lg:text-sm text-[#6B6080] truncate">
              Stok bahan baku dapur &amp; minuman cafe (gram, ml, pcs — tanpa label)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!hasAvailableStock}
            onClick={() => handleOpenWaste(null)}
            className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl border border-[#FECDD3] bg-white text-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-semibold transition-colors"
          >
            <AlertTriangle className="w-4 h-4" />
            <span>Catat Waste</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenStockIn(null)}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Bahan Masuk</span>
          </button>
        </div>
      </div>

      {/* Baris Tab & Filter */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-xl bg-white border border-[#E9E4F5] tabular-nums">
          <button
            type="button"
            onClick={() => setActiveTab('stock')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'stock'
                ? 'bg-[#6D28D9] text-white shadow-sm'
                : 'text-[#6B6080] hover:text-[#1F1633]'
            }`}
          >
            Stok Bahan ({ingredients.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mutations')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'mutations'
                ? 'bg-[#6D28D9] text-white shadow-sm'
                : 'text-[#6B6080] hover:text-[#1F1633]'
            }`}
          >
            Riwayat Mutasi ({mutations.length})
          </button>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#6B6080] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleTitleCaseChange(e, setSearchQuery)}
              placeholder={
                activeTab === 'stock'
                  ? 'Cari nama bahan...'
                  : 'Cari bahan, alasan, atau catatan...'
              }
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E9E4F5] bg-white text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-[#6D28D9]/15 transition"
            />
          </div>

          {activeTab === 'stock' ? (
            <select
              aria-label="Filter kelompok bahan"
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as GroupFilter)}
              className="h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-xs sm:text-sm font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9] transition-colors shrink-0"
            >
              <option value="all">Semua Kelompok</option>
              {INGREDIENT_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Filter jenis mutasi"
              value={mutationTypeFilter}
              onChange={(e) =>
                setMutationTypeFilter(e.target.value as MutationTypeFilter)
              }
              className="h-10 px-3 rounded-xl border border-[#E9E4F5] bg-white text-xs sm:text-sm font-medium text-[#1F1633] focus:outline-none focus:border-[#6D28D9] transition-colors shrink-0"
            >
              <option value="all">Semua Jenis</option>
              <option value="in">Masuk</option>
              <option value="usage">Terpakai</option>
              <option value="waste">Waste</option>
            </select>
          )}
        </div>
      </div>

      {/* Kartu Konten Tabel */}
      <div className="flex-1 min-h-0 overflow-hidden bg-white rounded-2xl border border-[#E9E4F5] flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain overflow-x-auto lg:overflow-x-hidden">
          {activeTab === 'stock' ? (
            filteredIngredients.length === 0 ? (
              <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-8">
                <div className="w-12 h-12 rounded-2xl bg-[#D1FAE5] text-[#059669] flex items-center justify-center mb-3">
                  <ChefHat className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#1F1633]">
                  {ingredients.length === 0
                    ? 'Belum ada data bahan baku'
                    : 'Bahan baku tidak ditemukan'}
                </p>
                <p className="text-xs text-[#6B6080] mt-1 max-w-sm">
                  {ingredients.length === 0
                    ? 'Klik "+ Bahan Masuk" untuk mulai mencatat stok bahan dapur & minuman cafe dalam gram, ml, atau pcs.'
                    : 'Coba ubah filter kelompok atau kata kunci pencarian.'}
                </p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                  <tr className="text-[11px] font-bold uppercase tracking-wider text-[#6B6080]">
                    <th className="py-3 px-4">Bahan</th>
                    <th className="py-3 px-4">Kelompok</th>
                    <th className="py-3 px-4 text-right">Sisa Stok</th>
                    <th className="py-3 px-4">Expired</th>
                    <th className="py-3 px-4 text-right">Modal / Unit</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                  {filteredIngredients.map((item) => {
                    const status = getIngredientStatus(item);
                    const expiryTier = getExpiryTier(item.expiredAt, item.stock);
                    const isLowOrOut = item.stock <= item.minStock;

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#F8F7FC]/80 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#1F1633] leading-snug">
                            {item.name}
                          </p>
                          <p className="text-[11px] text-[#6B6080] mt-0.5 tabular-nums">
                            Min: {item.minStock.toLocaleString('id-ID')} {item.unit}
                          </p>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getIngredientGroupBadgeClass(
                              item.group,
                            )}`}
                          >
                            {item.group}
                          </span>
                        </td>

                        <td
                          className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                            isLowOrOut ? 'text-[#BE123C]' : 'text-[#1F1633]'
                          }`}
                        >
                          {item.stock.toLocaleString('id-ID')} {item.unit}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-medium text-[#6B6080] tabular-nums">
                              {formatExpiryDate(item.expiredAt)}
                            </span>
                            {expiryTier === 'expired' && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFE4E6] text-[#BE123C]">
                                Exp
                              </span>
                            )}
                            {expiryTier === 'critical' && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFE4E6] text-[#BE123C]">
                                Kritis
                              </span>
                            )}
                            {expiryTier === 'warning' && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF3C7] text-[#B45309]">
                                Dekat
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-4 text-right text-xs font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                          {item.unitCost && item.unitCost > 0
                            ? formatUnitCost(item.unitCost, item.unit)
                            : '-'}
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenStockIn(item.id)}
                              aria-label={`Restok ${item.name}`}
                              title="Restok Bahan"
                              className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6D28D9] hover:bg-[#F3E8FF] hover:border-[#6D28D9] flex items-center justify-center transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={item.stock <= 0}
                              onClick={() => handleOpenWaste(item.id)}
                              aria-label={`Catat waste ${item.name}`}
                              title="Catat Waste"
                              className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#BE123C] hover:bg-[#FFF1F2] hover:border-[#FECDD3] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center transition-colors"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingIngredient(item)}
                              aria-label={`Edit ${item.name}`}
                              title="Edit Bahan"
                              className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#6D28D9] hover:border-[#6D28D9] hover:bg-[#F3E8FF]/40 flex items-center justify-center transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingIngredient(item)}
                              aria-label={`Hapus ${item.name}`}
                              title="Hapus Bahan"
                              className="w-8 h-8 rounded-lg border border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#BE123C] hover:border-[#FECDD3] hover:bg-[#FFF1F2] flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )
          ) : filteredMutations.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center p-8">
              <div className="w-12 h-12 rounded-2xl bg-[#F3E8FF] text-[#6D28D9] flex items-center justify-center mb-3">
                <History className="w-6 h-6" />
              </div>
              <p className="text-sm font-bold text-[#1F1633]">
                {mutations.length === 0
                  ? 'Belum ada riwayat mutasi bahan'
                  : 'Riwayat mutasi tidak ditemukan'}
              </p>
              <p className="text-xs text-[#6B6080] mt-1 max-w-sm">
                {mutations.length === 0
                  ? 'Setiap pencatatan bahan masuk, pemakaian, atau waste akan tampil otomatis di sini.'
                  : 'Coba ubah filter jenis mutasi atau kata kunci pencarian.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#F8F7FC] border-b border-[#E9E4F5]">
                <tr className="text-[11px] font-bold uppercase tracking-wider text-[#6B6080]">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Bahan</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Perubahan</th>
                  <th className="py-3 px-4 text-right">Stok Akhir</th>
                  <th className="py-3 px-4">Catatan / Alasan</th>
                  <th className="py-3 px-4 text-center">Bukti</th>
                  <th className="py-3 px-4 text-right">Nilai</th>
                  <th className="py-3 px-4">Oleh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E4F5]/70 text-sm">
                {filteredMutations.map((mut) => {
                  const isPositive = mut.qtyChange >= 0;
                  const typeBadge =
                    mut.type === 'in'
                      ? {
                          label: 'Masuk',
                          className: 'bg-[#D1FAE5] text-[#047857]',
                        }
                      : mut.type === 'usage'
                        ? {
                            label: 'Terpakai',
                            className: 'bg-[#F3E8FF] text-[#6D28D9]',
                          }
                        : {
                            label: 'Waste',
                            className: 'bg-[#FFE4E6] text-[#BE123C]',
                          };

                  const detailParts = [mut.reason, mut.note].filter(Boolean);

                  return (
                    <tr
                      key={mut.id}
                      className="hover:bg-[#F8F7FC]/80 transition-colors"
                    >
                      <td className="py-3 px-4 text-xs font-medium text-[#6B6080] tabular-nums whitespace-nowrap">
                        {formatMutationTime(mut.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#1F1633]">
                        {mut.ingredientName}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${typeBadge.className}`}
                        >
                          {typeBadge.label}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                          isPositive ? 'text-[#047857]' : 'text-[#BE123C]'
                        }`}
                      >
                        {isPositive ? '+' : '-'}
                        {Math.abs(mut.qtyChange).toLocaleString('id-ID')}{' '}
                        {mut.unit}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                        {mut.stockAfter.toLocaleString('id-ID')} {mut.unit}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6B6080] max-w-[220px] truncate">
                        {detailParts.length > 0 ? detailParts.join(' • ') : '-'}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {mut.proofImageUrl ? (
                          <button
                            type="button"
                            onClick={() => setPreviewProofMutation(mut)}
                            title="Lihat bukti foto waste"
                            className="group relative inline-flex items-center justify-center w-10 h-10 rounded-lg overflow-hidden border border-[#FECDD3] bg-[#FFF1F2] hover:ring-2 hover:ring-[#BE123C]/30 transition-all"
                          >
                            <img
                              src={mut.proofImageUrl}
                              alt={`Bukti waste ${mut.ingredientName}`}
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-[#1F1633]/0 group-hover:bg-[#1F1633]/35 flex items-center justify-center transition-colors">
                              <Camera className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                            </span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#6B6080]">-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right text-xs font-semibold text-[#1F1633] tabular-nums whitespace-nowrap">
                        {mut.totalCost && mut.totalCost > 0
                          ? `Rp ${mut.totalCost.toLocaleString('id-ID')}`
                          : '-'}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6B6080] whitespace-nowrap">
                        {mut.actorName}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modals */}
      <IngredientStockInModal
        open={isStockInOpen}
        ingredients={ingredients}
        initialIngredientId={stockInInitialId}
        onClose={() => {
          setIsStockInOpen(false);
          setStockInInitialId(null);
        }}
        onSaved={handleStockInSaved}
      />

      <IngredientWasteModal
        open={isWasteOpen}
        ingredients={ingredients}
        initialIngredientId={wasteInitialId}
        onClose={() => {
          setIsWasteOpen(false);
          setWasteInitialId(null);
        }}
        onSaved={handleWasteSaved}
      />

      <IngredientEditModal
        open={editingIngredient !== null}
        ingredient={editingIngredient}
        onClose={() => setEditingIngredient(null)}
        onSaved={handleEditSaved}
      />

      <ConfirmModal
        open={deletingIngredient !== null}
        title="Hapus Bahan Baku?"
        description={
          deletingIngredient
            ? `Data bahan "${deletingIngredient.name}" akan dihapus permanen dari daftar bahan baku.`
            : ''
        }
        confirmLabel="Hapus Bahan"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingIngredient(null)}
      />

      {previewProofMutation && previewProofMutation.proofImageUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm font-sans"
          role="dialog"
          aria-modal="true"
          aria-labelledby="waste-proof-preview-title"
          onClick={() => setPreviewProofMutation(null)}
        >
          <div
            className="max-w-[540px] w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] shadow-2xl bg-white border border-[#E9E4F5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 px-5 py-3.5 border-b border-[#E9E4F5] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="waste-proof-preview-title"
                  className="text-base font-bold text-[#1F1633] truncate"
                >
                  Bukti Foto Waste — {previewProofMutation.ingredientName}
                </h3>
                <p className="text-xs text-[#6B6080] tabular-nums mt-0.5">
                  {formatMutationTime(previewProofMutation.createdAt)} • Oleh{' '}
                  {previewProofMutation.actorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProofMutation(null)}
                aria-label="Tutup pratinjau bukti foto"
                className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/70 flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 bg-[#F8F7FC]">
              <div className="rounded-xl overflow-hidden border border-[#E9E4F5] bg-white flex items-center justify-center">
                <img
                  src={previewProofMutation.proofImageUrl}
                  alt={`Bukti foto waste ${previewProofMutation.ingredientName}`}
                  className="w-full max-h-[60vh] object-contain"
                />
              </div>

              <div className="rounded-xl bg-white border border-[#E9E4F5] p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#6B6080]">Jumlah Waste</span>
                  <span className="font-bold text-[#BE123C] tabular-nums">
                    -{Math.abs(previewProofMutation.qtyChange).toLocaleString('id-ID')}{' '}
                    {previewProofMutation.unit}
                  </span>
                </div>
                {previewProofMutation.reason && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#6B6080]">Alasan</span>
                    <span className="font-semibold text-[#1F1633]">
                      {previewProofMutation.reason}
                    </span>
                  </div>
                )}
                {previewProofMutation.note && (
                  <div className="flex items-start justify-between gap-3 pt-1 border-t border-[#E9E4F5]">
                    <span className="text-[#6B6080] shrink-0">Catatan</span>
                    <span className="text-[#1F1633] text-right">
                      {previewProofMutation.note}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

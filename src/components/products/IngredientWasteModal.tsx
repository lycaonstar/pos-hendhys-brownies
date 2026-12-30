import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, Camera, ImagePlus, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  recordIngredientWaste,
  WASTE_REASONS,
  type Ingredient,
} from '../../utils/ingredientService';
import { handleTitleCaseChange } from '../../utils/textFormat';

export interface IngredientWasteSavedPayload {
  ingredient: Ingredient;
  wastedQty: number;
  reason: string;
}

export interface IngredientWasteModalProps {
  open: boolean;
  ingredients: Ingredient[];
  initialIngredientId?: string | null;
  onClose: () => void;
  onSaved: (payload: IngredientWasteSavedPayload) => void;
}

type WasteReasonOption = (typeof WASTE_REASONS)[number];

const MAX_WASTE_PHOTO_DIMENSION = 800;
const MAX_WASTE_PHOTO_BYTES = 10 * 1024 * 1024;

function compressWastePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File harus berupa gambar (JPG, PNG, atau WebP).'));
      return;
    }
    if (file.size > MAX_WASTE_PHOTO_BYTES) {
      reject(new Error('Ukuran foto terlalu besar (maksimal 10 MB).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File foto tidak valid.'));
      img.onload = () => {
        const scale = Math.min(
          1,
          MAX_WASTE_PHOTO_DIMENSION / Math.max(img.width, img.height, 1),
        );
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses foto.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function parseDigits(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  const parsed = Number.parseInt(digits, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function IngredientWasteModal({
  open,
  ingredients,
  initialIngredientId,
  onClose,
  onSaved,
}: IngredientWasteModalProps) {
  const { user } = useAuth();
  const isSupervisor = user?.role === 'supervisor';

  const availableIngredients = useMemo(
    () => ingredients.filter((item) => item.stock > 0),
    [ingredients],
  );

  const [selectedIngredientId, setSelectedIngredientId] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [reason, setReason] = useState<WasteReasonOption>(WASTE_REASONS[0]);
  const [customReason, setCustomReason] = useState('');
  const [note, setNote] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState<string>('');
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const preselected = initialIngredientId
      ? availableIngredients.find((item) => item.id === initialIngredientId)
      : undefined;
    setSelectedIngredientId(preselected?.id ?? availableIngredients[0]?.id ?? '');
    setQtyText('');
    setReason(WASTE_REASONS[0]);
    setCustomReason('');
    setNote('');
    setProofImageUrl('');
    setIsProcessingPhoto(false);
    setPhotoError(null);
    setSubmitError(null);
  }, [open, initialIngredientId, availableIngredients]);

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

  const selected = useMemo(
    () =>
      availableIngredients.find((item) => item.id === selectedIngredientId) ?? null,
    [availableIngredients, selectedIngredientId],
  );

  const qty = parseDigits(qtyText);
  const exceedsStock = Boolean(selected && qty > selected.stock);
  const finalReason = reason === 'Lainnya' ? customReason.trim() : reason;
  const isCustomReasonInvalid =
    reason === 'Lainnya' && customReason.trim().length < 3;

  const canSubmit = Boolean(
    selected &&
      qty >= 1 &&
      !exceedsStock &&
      !isCustomReasonInvalid &&
      finalReason &&
      proofImageUrl &&
      !isProcessingPhoto,
  );

  const handlePhotoSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setSubmitError(null);
    setIsProcessingPhoto(true);
    try {
      const compressed = await compressWastePhoto(file);
      setProofImageUrl(compressed);
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Gagal memproses bukti foto.',
      );
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  const handleRemovePhoto = () => {
    setProofImageUrl('');
    setPhotoError(null);
  };

  const handleQtyChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) {
      setQtyText('');
      return;
    }
    const parsed = Number.parseInt(digits, 10);
    setQtyText(parsed > 0 ? String(parsed) : '');
    setSubmitError(null);
  };

  const handleSubmit = () => {
    if (!canSubmit || !selected) return;
    setSubmitError(null);

    try {
      const result = recordIngredientWaste({
        ingredientId: selected.id,
        qty,
        reason: finalReason,
        note: note.trim() || undefined,
        proofImageUrl,
        actorName: user?.displayLabel ?? user?.name ?? 'Kasir',
      });
      onSaved({
        ingredient: result.ingredient,
        wastedQty: qty,
        reason: finalReason,
      });
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Gagal mencatat waste bahan.',
      );
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingredient-waste-title"
      onClick={onClose}
    >
      <div
        className="max-w-[480px] w-full max-h-[90dvh] flex flex-col overflow-hidden rounded-[20px] shadow-2xl bg-white border border-[#E9E4F5]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-5 pb-3.5 border-b border-[#E9E4F5] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#FFE4E6] text-[#BE123C] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="ingredient-waste-title"
                className="text-lg font-bold text-[#1F1633] tracking-tight"
              >
                Catat Waste Bahan
              </h2>
              <p className="text-xs text-[#6B6080] mt-0.5 leading-relaxed">
                Kurangi stok untuk bahan basi, layu, tumpah, atau gagal masak.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal waste"
            className="w-8 h-8 rounded-xl text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F3E8FF]/70 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-3.5">
          {submitError && (
            <div className="rounded-xl bg-[#FFF1F2] border border-[#FECDD3] px-3.5 py-2.5 text-xs font-medium text-[#BE123C]">
              {submitError}
            </div>
          )}

          {/* 1. Pilih Bahan */}
          <div>
            <label className="block text-xs font-semibold text-[#1F1633] mb-1">
              Pilih Bahan <span className="text-[#BE123C]">*</span>
            </label>
            <select
              value={selectedIngredientId}
              onChange={(e) => {
                setSelectedIngredientId(e.target.value);
                setSubmitError(null);
              }}
              className="w-full h-10 px-3 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] focus:outline-none focus:bg-white focus:border-[#BE123C] focus:ring-2 focus:ring-[#BE123C]/15 transition-colors"
            >
              {availableIngredients.length === 0 ? (
                <option value="">Tidak ada bahan dengan stok tersedia</option>
              ) : (
                availableIngredients.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} • Sisa: {item.stock.toLocaleString('id-ID')} {item.unit}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* 2. Jumlah Terbuang */}
          <div>
            <label className="block text-xs font-semibold text-[#1F1633] mb-1">
              Jumlah Terbuang <span className="text-[#BE123C]">*</span>
            </label>
            <div className="relative flex items-center">
              <input
                type="text"
                inputMode="numeric"
                value={qtyText}
                onChange={(e) => handleQtyChange(e.target.value)}
                placeholder="Contoh: 200"
                className={`w-full h-10 pl-3.5 pr-14 rounded-xl border text-sm font-semibold tabular-nums text-[#1F1633] placeholder:font-normal placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:ring-2 transition-colors ${
                  exceedsStock
                    ? 'border-[#E11D48] bg-[#FFF1F2]/60 focus:border-[#E11D48] focus:ring-[#E11D48]/15'
                    : 'border-[#E9E4F5] bg-[#F8F7FC] focus:border-[#BE123C] focus:ring-[#BE123C]/15'
                }`}
              />
              <span className="absolute right-3 text-xs font-semibold text-[#6B6080] pointer-events-none">
                {selected?.unit || ''}
              </span>
            </div>
            {exceedsStock && (
              <p className="mt-1 text-[11px] font-medium text-[#BE123C]">
                Melebihi sisa stok tersedia.
              </p>
            )}
          </div>

          {/* 3. Alasan Waste */}
          <div>
            <span className="block text-xs font-semibold text-[#1F1633] mb-1.5">
              Alasan Waste <span className="text-[#BE123C]">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {WASTE_REASONS.map((option) => {
                const active = reason === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setReason(option)}
                    className={`px-3 py-2 rounded-xl border text-xs transition-colors text-left ${
                      active
                        ? 'border-[#BE123C] bg-[#FFF1F2] text-[#BE123C] font-semibold'
                        : 'border-[#E9E4F5] bg-white text-[#6B6080] hover:text-[#1F1633] hover:bg-[#F8F7FC]'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            {reason === 'Lainnya' && (
              <div className="mt-2">
                <input
                  type="text"
                  value={customReason}
                  onChange={(e) => handleTitleCaseChange(e, setCustomReason)}
                  placeholder="Contoh: Jatuh Saat Persiapan"
                  className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#BE123C] focus:ring-2 focus:ring-[#BE123C]/15 transition-colors"
                />
                {customReason.trim().length > 0 && customReason.trim().length < 3 && (
                  <p className="mt-1 text-[11px] font-medium text-[#BE123C]">
                    Tuliskan alasan minimal 3 karakter.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* 4. Catatan Tambahan */}
          <div>
            <label className="block text-xs font-semibold text-[#1F1633] mb-1">
              Catatan Tambahan{' '}
              <span className="text-[#6B6080] font-normal">(opsional)</span>
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => handleTitleCaseChange(e, setNote)}
              placeholder="Keterangan singkat jika perlu..."
              className="w-full h-10 px-3.5 rounded-xl border border-[#E9E4F5] bg-[#F8F7FC] text-sm text-[#1F1633] placeholder:text-[#6B6080]/70 focus:outline-none focus:bg-white focus:border-[#BE123C] focus:ring-2 focus:ring-[#BE123C]/15 transition-colors"
            />
          </div>

          {/* 5. Bukti Foto Waste */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-semibold text-[#1F1633]">
                Bukti Foto Waste <span className="text-[#BE123C]">*</span>
              </span>
              {proofImageUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#BE123C] hover:underline"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Hapus Foto</span>
                </button>
              )}
            </div>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handlePhotoSelected}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelected}
              className="hidden"
            />

            {proofImageUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-[#FECDD3] bg-[#F8F7FC]">
                <img
                  src={proofImageUrl}
                  alt="Pratinjau bukti foto waste"
                  className="w-full h-40 object-cover"
                />
                <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isProcessingPhoto}
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1F1633]/80 hover:bg-[#1F1633] text-white text-[11px] font-semibold backdrop-blur-sm transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Foto Ulang</span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessingPhoto}
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/90 hover:bg-white text-[#1F1633] text-[11px] font-semibold shadow-sm transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Ganti File</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#FECDD3] bg-[#FFF1F2]/40 p-3 space-y-2.5">
                <p className="text-[11px] text-[#6B6080] text-center leading-relaxed">
                  {isProcessingPhoto
                    ? 'Memproses foto bukti waste...'
                    : 'Wajib lampirkan foto kondisi bahan sebagai bukti waste.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isProcessingPhoto}
                    onClick={() => cameraInputRef.current?.click()}
                    className="h-9 px-3 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Ambil Foto</span>
                  </button>
                  <button
                    type="button"
                    disabled={isProcessingPhoto}
                    onClick={() => galleryInputRef.current?.click()}
                    className="h-9 px-3 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] disabled:opacity-50 text-[#1F1633] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#6D28D9]" />
                    <span>Pilih Galeri</span>
                  </button>
                </div>
              </div>
            )}

            {photoError && (
              <p className="mt-1 text-[11px] font-medium text-[#BE123C]">
                {photoError}
              </p>
            )}
          </div>

          {/* 5. Strip Ringkasan Merah Lembut */}
          {selected && (
            <div className="bg-[#FFF1F2] border border-[#FECDD3] rounded-xl px-3.5 py-2.5 text-xs text-[#9F1239] space-y-1 tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span>Sisa stok setelah waste</span>
                <span className="font-bold">
                  {Math.max(0, selected.stock - qty).toLocaleString('id-ID')}{' '}
                  {selected.unit}
                </span>
              </div>
              {isSupervisor &&
                selected.unitCost &&
                selected.unitCost > 0 &&
                qty > 0 && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#FECDD3]/70">
                    <span>Estimasi nilai waste</span>
                    <span className="font-bold">
                      Rp {Math.round(qty * selected.unitCost).toLocaleString('id-ID')}
                    </span>
                  </div>
                )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-[#E9E4F5] bg-[#F8F7FC]/60 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl border border-[#E9E4F5] bg-white hover:bg-[#F8F7FC] text-[#1F1633] text-xs sm:text-sm font-semibold transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleSubmit}
            className="h-10 px-4 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] disabled:bg-[#E9E4F5] disabled:text-[#6B6080] disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
          >
            Simpan Waste
          </button>
        </div>
      </div>
    </div>
  );
}

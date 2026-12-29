import { Link } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  Calculator,
  Clock,
  Info,
  LayoutDashboard,
  Package,
  ReceiptText,
  Settings,
  ShieldCheck,
  Store,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useShift } from '../context/ShiftContext';
import { formatRupiah } from '../utils/currencyUtils';
import {
  formatCountdownMmSs,
  formatIndonesianShortDate,
  formatTimeHm,
} from '../utils/shiftUtils';

export type PlaceholderPageKey =
  | 'kasir'
  | 'dashboard'
  | 'pesanan'
  | 'produk'
  | 'stok'
  | 'laporan'
  | 'pengaturan';

interface PageMeta {
  title: string;
  subtitle: string;
  phase: string;
  description: string;
  icon: LucideIcon;
  supervisorOnly: boolean;
}

const PAGE_METADATA: Record<PlaceholderPageKey, PageMeta> = {
  kasir: {
    title: 'Kasir POS',
    subtitle: 'Katalog produk, keranjang, varian/topping, dan pembayaran cepat.',
    phase: 'Fase 3',
    description:
      'Layar Kasir POS penuh dengan grid produk, filter kategori, modal pilih varian & topping, fitur Simpan/Tahan pesanan, pembayaran Tunai/QRIS Statis/EDC, dan cetak struk thermal 58mm/80mm akan dibangun pada Fase 3.',
    icon: Calculator,
    supervisorOnly: false,
  },
  dashboard: {
    title: 'Dashboard Eksekutif',
    subtitle: 'Ringkasan performa penjualan, shift aktif, dan peringatan stok.',
    phase: 'Fase 5',
    description:
      'Ringkasan omzet harian, transaksi terbaru, produk terlaris, status kedaluwarsa batch terdekat, dan log otorisasi pembatalan Supervisor akan dibangun pada Fase 5.',
    icon: LayoutDashboard,
    supervisorOnly: true,
  },
  pesanan: {
    title: 'Daftar Pesanan',
    subtitle: 'Pantau pesanan aktif, ditahan, selesai, dan riwayat pembatalan.',
    phase: 'Fase 4',
    description:
      'Pengelolaan pesanan ditahan (held), riwayat struk selesai, serta alur pembatalan/void dengan otorisasi PIN Supervisor dan alasan wajib akan dibangun pada Fase 4.',
    icon: ReceiptText,
    supervisorOnly: false,
  },
  produk: {
    title: 'Manajemen Produk',
    subtitle: 'Kelola katalog brownies, harga, kategori, varian, dan topping.',
    phase: 'Fase 4',
    description:
      'Daftar produk lengkap dengan tambah/ubah menu, pengaturan varian dan topping, batas stok minimum, serta unggah gambar ke Cloudflare R2 akan dibangun pada Fase 4.',
    icon: Package,
    supervisorOnly: true,
  },
  stok: {
    title: 'Manajemen Stok & Batch',
    subtitle: 'Pelacakan batch masuk, tanggal kedaluwarsa, dan potongan FEFO.',
    phase: 'Fase 4',
    description:
      'Pencatatan stok masuk per batch dengan tanggal kedaluwarsa dan monitoring sisa stok menggunakan aturan First Expired, First Out (FEFO) akan dibangun pada Fase 4.',
    icon: Boxes,
    supervisorOnly: false,
  },
  laporan: {
    title: 'Laporan & Analitik',
    subtitle: 'Rekap penjualan, arus kas per shift, dan performa metode bayar.',
    phase: 'Fase 5',
    description:
      'Laporan penjualan berkala, rekonsiliasi shift kasir, perbandingan Tunai/QRIS/EDC, dan audit log void akan dibangun pada Fase 5.',
    icon: BarChart3,
    supervisorOnly: true,
  },
  pengaturan: {
    title: 'Pengaturan Toko',
    subtitle: 'Konfigurasi printer thermal, outlet, QRIS statis, dan PIN pengguna.',
    phase: 'Fase 5',
    description:
      'Pengaturan profil toko, lebar kertas struk thermal (58mm/80mm), manajemen akun & reset PIN kasir, serta parameter lockout/auto-lock akan dibangun pada Fase 5.',
    icon: Settings,
    supervisorOnly: true,
  },
};

export default function PlaceholderPage({ pageKey }: { pageKey: PlaceholderPageKey }) {
  const { user, supervisorIdleRemainingSec } = useAuth();
  const { activeShift, hasOpenShift } = useShift();

  if (!user) return null;

  const meta = PAGE_METADATA[pageKey];
  const Icon = meta.icon;
  const isSupervisor = user.role === 'supervisor';

  return (
    <div className="flex-1 flex flex-col">
      {/* Header Halaman */}
      <header className="bg-crisp-white border-b border-subtle-divider px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary-soft border border-primary-tonal-border flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5 text-royal-amethyst" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-charcoal-purple tracking-tight">
                {meta.title}
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-primary-soft text-royal-amethyst text-[11px] font-semibold">
                {meta.phase}
              </span>
              {meta.supervisorOnly && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-champagne-gold/25 border border-champagne-gold text-charcoal-purple text-[11px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Khusus Supervisor</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-[13px] text-slate-purple">{meta.subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasOpenShift && activeShift ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-badge-emerald/70 border border-badge-emerald-ink/20 text-badge-emerald-ink text-xs font-semibold tabular-nums">
              <span className="w-2 h-2 rounded-full bg-badge-emerald-ink" aria-hidden="true" />
              <span>
                {activeShift.shiftName} • Modal {formatRupiah(activeShift.openingCash)}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-lavender-mist border border-subtle-divider text-slate-purple text-xs font-medium">
                Belum Ada Shift Aktif
              </span>
              {pageKey === 'kasir' && (
                <Link
                  to="/buka-shift"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-royal-amethyst hover:bg-royal-amethyst-hover text-white text-xs font-semibold transition-colors"
                >
                  <Store className="w-3.5 h-3.5" />
                  <span>Buka Shift Baru</span>
                </Link>
              )}
            </div>
          )}

          {isSupervisor && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-badge-amber/60 border border-champagne-gold text-badge-amber-ink text-xs font-semibold tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Auto-Lock {formatCountdownMmSs(supervisorIdleRemainingSec ?? 300)}</span>
            </div>
          )}
        </div>
      </header>

      {/* Isi Placeholder */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8 flex flex-col gap-5 max-w-4xl w-full">
        <section className="bg-crisp-white rounded-2xl border border-subtle-divider shadow-velvet-card p-5 sm:p-7 flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-primary-soft border border-champagne-gold/70 flex items-center justify-center shrink-0 mt-0.5">
              <Info className="w-4 h-4 text-royal-amethyst" />
            </div>
            <div className="flex flex-col gap-1">
              <h2 className="text-[15px] font-bold text-charcoal-purple">
                Tahap Pengembangan: {meta.phase}
              </h2>
              <p className="text-sm text-slate-purple leading-relaxed">{meta.description}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Kartu Sesi Aktif */}
            <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-4 flex flex-col gap-2.5">
              <span className="text-xs font-semibold text-slate-purple uppercase tracking-wide">
                Sesi Pengguna
              </span>
              <div className="flex items-center gap-3">
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.displayLabel}
                    className={`w-10 h-10 rounded-full object-cover border ${
                      isSupervisor ? 'border-champagne-gold' : 'border-champagne-gold/50'
                    } shrink-0`}
                  />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-primary-soft text-royal-amethyst border border-champagne-gold/50 flex items-center justify-center text-xs font-bold shrink-0">
                    {user.initials}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-charcoal-purple truncate">
                    {user.displayLabel}
                  </p>
                  <p className="text-xs text-slate-purple">
                    {isSupervisor ? 'Supervisor (Akses Penuh)' : 'Kasir Operasional'}
                  </p>
                </div>
              </div>
            </div>

            {/* Kartu Status Shift */}
            <div className="rounded-xl bg-lavender-mist border border-subtle-divider p-4 flex flex-col gap-1.5">
              <span className="text-xs font-semibold text-slate-purple uppercase tracking-wide">
                Status Shift
              </span>
              {activeShift ? (
                <div className="flex flex-col gap-1 text-[13px] tabular-nums">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-purple">Shift / Kasir</span>
                    <span className="font-semibold text-charcoal-purple text-right">
                      {activeShift.shiftName} • {activeShift.cashierName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-purple">Mulai</span>
                    <span className="font-medium text-charcoal-purple">
                      {formatIndonesianShortDate(new Date(activeShift.openedAt))} •{' '}
                      {formatTimeHm(activeShift.openedAt)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-purple">Modal Awal</span>
                    <span className="font-bold text-deep-velvet-purple">
                      {formatRupiah(activeShift.openingCash)}
                    </span>
                  </div>
                  {activeShift.note && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-purple">Catatan</span>
                      <span className="text-charcoal-purple truncate max-w-[190px]">
                        {activeShift.note}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-purple mt-1">
                  Tidak ada shift kasir yang sedang dibuka pada perangkat ini.
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-purple border-t border-subtle-divider pt-4">
            Gunakan tombol ikon <strong className="text-charcoal-purple">Logout</strong> di kiri
            bawah sidebar untuk menguji opsi{' '}
            <strong className="text-charcoal-purple">Ganti Kasir / Kunci Layar</strong> atau{' '}
            <strong className="text-charcoal-purple">Tutup Shift &amp; Keluar</strong>.
          </p>
        </section>
      </main>
    </div>
  );
}

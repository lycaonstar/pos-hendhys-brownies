# Spesifikasi Proyek — POS Hendhy's Brownies

Dokumen ini menjadi acuan tunggal untuk pengembangan aplikasi **POS Hendhy's Brownies** secara bertahap agar performa tetap *ultra-lightweight*, konsisten secara visual, dan bersih secara arsitektur.

## 1. Tech Stack & Arsitektur

- **Frontend:** Vite + React 19 + TypeScript (`strict: true`) + Tailwind CSS v3.
- **Routing:** `react-router-dom` v6 dengan code-splitting `React.lazy()` + `Suspense` per halaman.
- **Ikon:** `lucide-react` saja (tree-shakeable). Dilarang menambahkan MUI, Ant Design, Chakra, Bootstrap, FontAwesome, Material Icons, atau Framer Motion.
- **Animasi:** 100% CSS murni (`transition` dan `@keyframes` ringan).
- **Tipografi:** `Plus Jakarta Sans` (hanya bobot `400;500;600;700`, `display=swap`, fallback system font) dengan `tabular-nums` pada angka, PIN, jam, tanggal, dan nominal uang.
- **Deployment Frontend:** Cloudflare Pages (SPA routing melalui `public/_redirects`: `/* /index.html 200`).
- **Backend & Penyimpanan:** Cloudflare Pages Functions / Workers + PostgreSQL (`pgcrypto` UUID) + Cloudflare R2 (aset foto produk & QRIS statis).

## 2. Design System — Royal Velvet Luxury

Palet warna resmi untuk seluruh antarmuka:

| Token | Hex | Kegunaan |
| :--- | :--- | :--- |
| Deep Velvet Purple | `#2E1065` | Panel branding kiri, header gelap |
| Velvet Night | `#1A0B2E` | Ujung gradien gelap, pill status |
| Royal Amethyst | `#6D28D9` | Tombol aksi utama, indikator aktif |
| Royal Amethyst Hover | `#5B21B6` | Hover tombol aksi utama |
| Primary Soft | `#F3E8FF` | Highlight tab aktif, latar pilihan terpilih |
| Champagne Gold | `#E5C158` | Aksen mewah tipis, badge Supervisor, status dot |
| Lavender Mist | `#F8F7FC` | Latar halaman & tombol digit keypad |
| Crisp White | `#FFFFFF` | Kartu mengambang, input, modal |
| Subtle Divider | `#E9E4F5` | Garis batas halus antar elemen |
| Charcoal Purple | `#1F1633` | Teks utama dan judul |
| Slate Purple | `#6B6080` | Teks sekunder, hint, caption |
| Error | `#BA1A1A` | Pesan error & indikator PIN salah |

- **Radius:** Kartu `16px` (`rounded-2xl`), tombol/input/keypad `12px` (`rounded-xl`), tab/opsi `8px` (`rounded-lg`), pill/avatar/dot `9999px` (`rounded-full`).
- **Elevasi:** Shadow ungu ambient halus `0 20px 50px -12px rgba(46, 16, 101, 0.08)`.
- **Bahasa UI:** 100% Bahasa Indonesia yang hangat, ringkas, dan jelas.

## 3. Autentikasi & Keamanan

- Login menggunakan **PIN 6 digit** untuk dua role:
  - `cashier`: akses operasional kasir & shift.
  - `supervisor`: otoritas penuh (dashboard, laporan, manajemen produk/stok, reset PIN, otorisasi pembatalan).
- **Lockout:** Salah memasukkan PIN **5 kali berturut-turut** pada pengguna yang sama akan mengunci input pengguna tersebut selama **30 detik** (pada backend menggunakan kolom `failed_attempts` & `locked_until`).
- **Penyimpanan Sesi:** `sessionStorage` di sisi klien; integrasi produksi diarahkan ke endpoint `/api/auth/login-pin` pada Cloudflare Workers dengan toggle env `VITE_USE_MOCK`.
- **Auto-Lock Supervisor:** Khusus sesi dengan role `supervisor`, aplikasi otomatis mengakhiri sesi dan mengarahkan kembali ke `/login` setelah **5 menit** tanpa aktivitas mouse, keyboard, atau sentuhan.

## 4. Aturan Pembatalan & Void Pesanan

- **Draft di keranjang (`draft`) & Pesanan Ditahan (`held`, belum dibayar):** Kasir bebas mengubah jumlah, menghapus item, mengosongkan keranjang, atau membatalkan pesanan **tanpa PIN Supervisor**.
- **Aksi krusial (WAJIB PIN Supervisor):**
  1. Void transaksi **`paid` (lunas)** (disertai alasan pembatalan wajib, **rollback stok otomatis** kembali ke batch asal, dan pencatatan permanen di tabel audit `order_void_logs`).
  2. Pemberian **diskon manual**.
  3. **Ubah atau hapus stok maupun harga** produk.

## 5. Manajemen Inventaris (Batch Expiry & FEFO)

- Setiap barang masuk dicatat pada tabel `stock_batches` dengan tanggal kedaluwarsa (`expires_at`), kuantitas awal, dan sisa kuantitas (`remaining_qty`).
- Pengurangan stok saat transaksi wajib mengikuti aturan **FEFO (First Expired, First Out)** — batch dengan tanggal kedaluwarsa paling dekat dipotong terlebih dahulu.
- Detail alokasi batch disimpan pada `order_items.batch_allocations` agar rollback saat void selalu presisi.

## 6. Alur Operasional POS

1. Login PIN Kasir / Supervisor.
2. Buka Shift (modal kas awal & catatan) sebelum mulai transaksi.
3. Katalog Kasir: filter kategori, pilih varian & topping, kelola keranjang (`draft`), serta fitur **Hold / Panggil Pesanan**.
4. Pembayaran: **Tunai**, **QRIS Statis**, dan **EDC** (dengan hitung kembalian otomatis untuk tunai).
5. Cetak Struk Thermal: mendukung lebar kertas **`58mm`** dan **`80mm`**.
6. Tutup Shift: rekap kas fisik vs sistem, selisih, dan ringkasan pembayaran.

## 7. Standar Aset & Referensi

- Folder `stitch_hendhy_s_brownies_pos_login/` hanya menjadi referensi desain dan **wajib** dikecualikan dari Git, TypeScript, Vite watcher, dan bundle produksi.
- Dilarang menyalin file `code.html` mentah atau string gambar `base64` ke dalam kode aplikasi. Semua aset gambar yang dipakai disimpan terkompresi di `public/assets/`.

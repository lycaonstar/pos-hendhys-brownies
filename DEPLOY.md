# Panduan Deploy Rp 0 (Tanpa Kartu Kredit) — POS Hendhy's Brownies

Status saat ini: **Database PostgreSQL & Server API 24 Jam SUDAH AKTIF!**

- **Supabase Project:** `pos-hendhys-brownies` (`umtdavzhigcjwtslfare`, region Singapore `ap-southeast-1`, `$0` Free Plan)
- **Live Edge Function API:** `https://umtdavzhigcjwtslfare.supabase.co/functions/v1/pos-api`
- **Skema & Seed:** Sudah terpasang (`init_pos_hendhys_brownies`, 0 isu keamanan/performa)
  - **Rina — Kasir 1:** PIN `111111`
  - **Budi — Kasir 2:** PIN `222222`
  - **Hendhy — Supervisor:** PIN `999999`

---

## Langkah Selanjutnya — Online-kan Frontend & Auto-Update dari GitHub (Cloudflare Pages)

### 1. Upload Proyek ke GitHub

Jalankan di terminal folder proyek:

```bash
git init
git add .
git commit -m "POS Hendhy's Brownies - Live Supabase PostgreSQL & PWA/Kiosk"
git branch -M main
git remote add origin https://github.com/lycaonstar/pos-hendhys-brownies.git
git push -u origin main
```

*(Catatan: file `.env` sudah masuk `.gitignore`. Jangan pernah menaruh `service_role` / `sb_secret_...` di frontend.)*

### 2. Hubungkan Repo GitHub ke Cloudflare Pages

1. Buka [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Pilih repository GitHub `pos-hendhys-brownies`.
3. Isi konfigurasi build:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Tambahkan Environment Variables di Cloudflare Pages:
   - `VITE_USE_MOCK` = `false`
   - `VITE_API_BASE_URL` = `https://umtdavzhigcjwtslfare.supabase.co/functions/v1/pos-api`
   - `VITE_PUBLIC_API_KEY` = *(publishable key `sb_publishable_...` dari `.env` lokal)*
5. Klik **Save and Deploy**.

### 3. Aktifkan Keep-Alive 24/7/365 di GitHub

Agar database Supabase tidak pernah *pause* saat toko libur 7 hari:

1. Di repo GitHub, buka **Settings → Secrets and variables → Actions → Variables**.
2. Klik **New repository variable**:
   - **Name:** `APP_URL`
   - **Value:** `https://umtdavzhigcjwtslfare.supabase.co/functions/v1/pos-api` *(atau domain Cloudflare Pages kamu jika memakai `functions/api/health`)*
3. GitHub Actions (`.github/workflows/supabase-keepalive.yml`) akan otomatis mengirim ping ke `/api/health` tiap 3 hari sekali secara gratis.

### 4. Hubungkan Laptop Kiosk & HP

- **Laptop / PC POS (Mode Kiosk Layar Penuh):**
  Setelah Cloudflare Pages aktif, buka `C:\Users\KEVIN\AppData\Local\HendhysPOS\pos-url.txt`, ganti isinya menjadi:
  ```text
  https://nama-project.pages.dev/?kiosk=1
  ```
- **HP / Tablet (Android / iPhone):**
  Buka `https://nama-project.pages.dev` di Chrome (Android) atau Safari (iOS), lalu tekan **`Download / Pasang`** atau **Tambahkan ke Layar Utama**.

---

## Cara Update Aplikasi dari Jauh di Kemudian Hari

1. Perbaiki kode dari laptop/rumah.
2. Jalankan `git add . && git commit -m "Update" && git push`.
3. Cloudflare Pages otomatis mem-build dalam ~30–45 detik.
4. Dalam ±1 menit, layar **PC POS & HP toko** otomatis memunculkan banner:
   > **"Pembaruan Sistem Tersedia — Perbarui Sekarang"**

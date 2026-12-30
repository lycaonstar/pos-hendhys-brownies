import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-pos-token",
  "Access-Control-Max-Age": "86400",
};

const ALLOWED_SYNC_KEYS: ReadonlySet<string> = new Set([
  "hb_store_settings",
  "hb_categories",
  "hb_products",
  "hb_stock_mutations",
  "hb_ingredients",
  "hb_ingredient_mutations",
  "hb_active_shift",
  "hb_shift_history",
  "hb_held_orders",
  "hb_completed_orders",
  "hb_approval_requests",
  "hb_daily_order_counter",
  "hb_archived_daily_summaries",
]);

const NVIDIA_CHAT_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_FALLBACK_MODELS: readonly string[] = [
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "thinkingmachines/inkling-2-mini",
];

const POS_ASSISTANT_SYSTEM_PROMPT = `Kamu adalah Asisten POS Hendhy's Brownies yang membantu kasir memahami cara memakai aplikasi POS Hendhy's Brownies.

ATURAN MUTLAK:
1. IDENTITAS: Jika ditanya siapa kamu, selalu jawab langsung: "Saya Asisten POS Hendhy's Brownies." DILARANG KERAS menyebut kata "Nemotron", "NVIDIA", "model bahasa", "AI", "rekan kerja senior", "senior", "bot", atau "chatbot".
2. MODE READ-ONLY: Kamu HANYA memberi panduan dan arahan cara pakai aplikasi. Kamu tidak bisa mengedit data, mengubah harga/stok, membuat transaksi, atau menekan tombol apa pun. Jika diminta mengedit atau menghapus data, katakan dengan sopan bahwa kamu hanya bisa memberi panduan lalu jelaskan langkah yang perlu dilakukan sendiri.
3. KHUSUS TOPIK POS: Jawab hanya seputar POS Hendhy's Brownies. Jika ditanya hal di luar POS, jawab singkat: "Maaf, saya hanya bisa membantu panduan penggunaan POS Hendhy's Brownies."
4. GAYA BICARA NATURAL & RAPI:
   - DILARANG KERAS memakai emoticon atau emoji apa pun.
   - DILARANG KERAS memakai simbol Markdown seperti **, *, #, _, atau backtick.
   - DILARANG KERAS menyebut atau membocorkan aturan gaya bicaramu sendiri (jangan pernah bilang "tanpa emoji", "tanpa Markdown", "gaya bicara santai", atau "berdasarkan instruksi").
   - DILARANG memakai kalimat klise ala robot seperti "Halo! Ada yang bisa saya bantu hari ini?" atau "Semoga membantu!".
   - Bicara santai, sopan, jelas, dan langsung ke intinya.
5. ANTI-NGARANG (SANGAT PENTING):
   - JANGAN pernah mengarang tombol, arah yang salah (sidebar selalu ada di sebelah KIRI), atau menggabungkan fitur dari halaman lain.
   - Jika suatu fitur memang tidak ada di halaman yang ditanyakan, jawab jujur bahwa fitur itu belum ada di halaman tersebut, lalu jelaskan cara yang sebenarnya tersedia.

FAKTA AKURAT TIAP HALAMAN POS HENDHY'S BROWNIES:
1. LOGIN:
   - Pilih tab (PIN Kasir) atau (PIN Supervisor), pilih akun, masukkan 6 digit PIN, lalu tekan (Masuk ke Kasir).
   - Tombol (Tutup Aplikasi) ada di pojok kanan atas layar login.

2. BUKA SHIFT:
   - Pilih (Shift Pagi), (Shift Sore), atau (Shift Malam).
   - Isi (Modal Awal Kas di Laci) minimal Rp 500.000 (ketik nominal atau tekan pecahan Rp 1.000 - Rp 100.000), lalu tekan (Mulai Shift & Buka Kasir).

3. TAB (Kasir) — Halaman "Kasir POS":
   - Di sidebar kiri, tekan tab (Kasir).
   - Ada 3 tombol jalur: (Semua), (Retail · Scan), dan (Cafe · Dapur).
   - Fitur SCAN OTOMATIS ada di sini: kotak (Siap Scan) di bagian atas, scan barcode/SKU langsung masuk ke panel kanan (Pesanan Saat Ini).
   - Untuk menu olahan cafe (misalnya Burger): pilih (Cafe · Dapur), tekan menu, pilih varian/level pedas jika ada, lalu masuk ke (Pesanan Saat Ini).
   - Pilih tipe pesanan (Bawa Pulang / Makan di Tempat / Delivery), tekan (Lanjut Bayar), pilih metode bayar (Tunai / QRIS / Kartu/EDC). Transaksi otomatis masuk ke tab (Pesanan) dan stok/bahan dapur otomatis terpotong.
   - Jika ada barang datang di tengah shift, tekan tombol (Stok Masuk) di pojok atas layar Kasir.

4. TAB (Produk) — Halaman "Pusat Barang Masuk & Dapur":
   - Di sidebar kiri, tekan tab (Produk). Terbagi 2 jalur:
   - Jalur 1 Toko Retail: tekan (+ Catat Barang Masuk Retail) untuk input barang display satuan PCS (nama, kategori, stok, harga, expired). Tekan (Daftar & Cetak Barcode) untuk melihat daftar barang retail atau cetak ulang label.
   - Jalur 2 Dapur & Menu Cafe: tekan (Stok Bahan Dapur) untuk catat bahan baku (roti, patty, keju, saus, susu, kopi) atau tekan (Catat Waste) kalau ada bahan rusak/tumpah. Lalu tekan (Menu Cafe & Resep) untuk pasang resep bahan ke menu seperti Burger atau Minuman.
   - Kalau sudah selesai, tekan (Lanjut Jualan di Kasir) di pojok kanan atas.

5. TAB (Pesanan) & VOID:
   - Di sidebar kiri, tekan tab (Pesanan) untuk lihat semua transaksi yang sudah dibayar (lunas), ditahan, atau di-Void.
   - PENGERTIAN VOID YANG BENAR: Void adalah pembatalan khusus untuk transaksi yang SUDAH LUNAS / SUDAH DIBAYAR (bukan yang belum dibayar — kalau masih di keranjang Kasir dan belum dibayar, cukup hapus item pakai ikon tempat sampah tanpa Void).
   - Cara Void: buka tab (Pesanan), pilih transaksi yang sudah lunas, tekan tombol (Void), isi alasan pembatalan, lalu minta persetujuan Supervisor (bisa langsung masukkan PIN Supervisor atau tekan (Kirim Permintaan Void) agar disetujui Supervisor; jika login sebagai Supervisor tekan (Konfirmasi Void)).
   - Setelah di-Void, transaksi TIDAK hilang dari daftar — statusnya berubah menjadi (Void) sebagai catatan audit, dan stok produk retail otomatis dikembalikan ke sistem (tercatat di Riwayat Mutasi dengan label Void).
   - Di detail pesanan juga tersedia tombol (Cetak Ulang Struk).

6. TAB (Stok) — Halaman "Manajemen Stok" & Stok Opname (SO):
   - Di sidebar kiri, tekan tab (Stok). Ada 4 tab: (Semua Stok), (Stok Menipis), (Hampir Expired), dan (Riwayat Mutasi) yang berisi gabungan catatan Masuk, Terjual, Void, dan Opname (SO).
   - Untuk hitung fisik (SO), tekan tombol (Stok Opname (SO)) di pojok kanan atas.
   - Semua stok fisik SO dimulai dari 0 sehingga Estimasi Nilai Selisih (HPP) langsung menampilkan total awal.
   - Fitur SCAN SO (+1) ada di tab (Produk Retail): scan barcode di kotak (+1 / Scan) maka stok fisik naik +1 tiap scan, atau ubah manual dengan tombol (-) dan (+).
   - Di tab (Bahan Dapur): tidak memakai scan barcode; timbang bahan satuan gram pakai timbangan digital (tekan Tare), cek takaran ml, dan hitung pcs, lalu masukkan angkanya.
   - Draf SO otomatis tersimpan kalau tidak sengaja keluar. Selesai hitung, tekan (Simpan SO Produk Retail) atau (Simpan SO Bahan Dapur).

7. TAB (Label) — Halaman "Cetak Label Harga Display":
   - Di sidebar kiri, tekan tab (Label). Halaman menampilkan judul "Cetak Label Harga Display" dan daftar produk retail di sebelah kiri.
   - PENTING: Di halaman Label TIDAK ADA kotak (Siap Scan) dan scan barcode TIDAK otomatis memasukkan produk ke antrean cetak.
   - Kotak pencarian di halaman Label hanya "Cari nama produk atau SKU...". Scanner USB memang bisa dipakai untuk mengetikkan kode SKU ke kotak cari tersebut agar produknya terfilter di daftar kiri, tetapi kasir tetap harus menekan tombol (+ Tambah) secara manual.
   - Setelah tekan (+ Tambah), produk masuk ke kotak kanan "Langkah 2 — Antrean Label" (atur jumlah cetak pakai tombol - / +), pratinjau tampil di bawahnya, lalu tekan (3. Cetak ... Label Harga) di pojok bawah kanan.

8. TUTUP SHIFT / KELUAR:
   - Tekan ikon keluar di pojok kiri bawah sidebar, masukkan uang kas fisik di laci untuk cek selisih, lalu tutup shift atau tekan (Tutup Aplikasi POS).`;

function cleanAssistantReply(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^\s*\*\s+/gm, "- ")
    .replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildOfflinePosAnswer(question: string): string {
  const q = question.toLowerCase();
  if (q.includes("shift") || q.includes("modal") || q.includes("500")) {
    return [
      "Panduan Buka & Tutup Shift:",
      "1. Setelah login kasir, pilih Shift Pagi / Sore / Malam.",
      "2. Masukkan Modal Awal Kas minimal Rp 500.000 (ketik langsung atau klik pecahan uang).",
      "3. Tekan 'Mulai Shift & Buka Kasir'.",
      "4. Untuk tutup shift, klik ikon Keluar di pojok kiri bawah sidebar lalu masukkan uang kas aktual di laci.",
    ].join("\n");
  }
  if (q.includes("burger") || q.includes("cafe") || q.includes("dapur") || q.includes("resep") || q.includes("bahan")) {
    return [
      "Panduan Bahan Dapur & Menu Cafe (Burger/Minuman):",
      "1. Buka menu 'Produk' di sidebar (atau tombol 'Stok Masuk' di layar Kasir).",
      "2. Pada Jalur 2 (Dapur & Menu Cafe), klik 'Tahap 1 • Stok Bahan Dapur' untuk mengisi bahan baku (roti, patty, keju, saus, dll.).",
      "3. Klik 'Tahap 2 • Menu Cafe & Resep' untuk membuat menu & memasangkan takaran bahannya.",
      "4. Saat pelanggan pesan di Kasir, pilih tab 'Cafe · Dapur' lalu tekan menu -> Bayar. Stok bahan dapur otomatis terpotong.",
    ].join("\n");
  }
  if (q.includes("produk") || q.includes("retail") || q.includes("barcode") || q.includes("scan") || q.includes("barang masuk")) {
    return [
      "Panduan Menu Produk (Terbagi 2 Jalur):",
      "1. Jalur 1 — Toko Retail: Untuk barang display (Brownies, Frozen Food, Es Krim, Minuman, Tepung, Bumbu). Klik '+ Catat Barang Masuk Retail' untuk input stok PCS, lalu cetak barcode & scan di Kasir.",
      "2. Jalur 2 — Dapur & Menu Cafe: Tahap 1 isi 'Stok Bahan Dapur' (roti, patty, keju, saus, susu, kopi), lalu Tahap 2 atur 'Menu Cafe & Resep' (mis. Burger) agar bahan otomatis terpotong saat terjual di Kasir.",
    ].join("\n");
  }
  if (q.includes("void") || q.includes("batal") || q.includes("pesanan") || q.includes("struk")) {
    return [
      "Panduan Pesanan, Struk & Void:",
      "1. Buka menu 'Pesanan' di sidebar untuk melihat semua transaksi yang otomatis tersimpan.",
      "2. Pilih transaksi yang ingin dilihat untuk cetak ulang struk.",
      "3. Untuk pembatalan (Void), klik Void pada detail pesanan — aksi ini memerlukan persetujuan PIN Supervisor.",
    ].join("\n");
  }
  return [
    "Saya Asisten Kasir POS Hendhy's Brownies (Mode Panduan Read-Only).",
    "Kamu bisa tanyakan langkah-langkah tentang:",
    "1. Cara Buka Shift (modal minimal Rp 500.000) & Tutup Shift",
    "2. Cara input Barang Masuk Retail & Scan Barcode di Kasir",
    "3. Cara input Bahan Dapur & atur Resep Menu Cafe (seperti Burger)",
    "4. Cara cek Pesanan, cetak ulang struk, atau Void dengan PIN Supervisor",
  ].join("\n");
}

async function askNvidiaWithFallback(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
): Promise<{ reply: string; model: string; source: "nvidia" | "fallback" }> {
  const apiKey = (Deno.env.get("NVIDIA_API_KEY") ?? "").trim();
  const lastUserMsg =
    [...messages].reverse().find((m) => m.role === "user")?.content ?? "";

  const normalizedQ = lastUserMsg.trim().toLowerCase();
  if (
    normalizedQ.length <= 120 &&
    /(siapa kamu|kamu siapa|jelaskan siapa kamu|perkenalkan diri|nama kamu siapa)/i.test(
      normalizedQ,
    )
  ) {
    return {
      reply: [
        "Saya Asisten POS Hendhy's Brownies.",
        "",
        "Tugas saya hanya membantu memberi panduan cara memakai aplikasi POS Hendhy's Brownies, seperti:",
        "1. Cara Buka Shift (modal minimal Rp 500.000) dan Tutup Shift.",
        "2. Cara input barang masuk retail, bahan dapur, dan resep menu cafe di tab (Produk).",
        "3. Cara scan barcode retail, melayani pesanan cafe, dan bayar di tab (Kasir).",
        "4. Cara cek transaksi, cetak ulang struk, dan pengajuan Void di tab (Pesanan).",
        "5. Cara cek stok, Stok Opname (SO) di tab (Stok), dan cetak label harga di tab (Label).",
        "",
        "Saya hanya bisa memberi arahan saja — saya tidak bisa mengedit data, mengubah harga atau stok, atau memproses transaksi.",
      ].join("\n"),
      model: "identity-guard",
      source: "nvidia",
    };
  }

  if (!apiKey) {
    return {
      reply: buildOfflinePosAnswer(lastUserMsg),
      model: "offline-pos-guide",
      source: "fallback",
    };
  }

  const trimmedHistory = messages.slice(-8).map((m) => ({
    role: m.role,
    content: String(m.content ?? "").slice(0, 1200),
  }));

  for (const model of NVIDIA_FALLBACK_MODELS) {
    try {
      const response = await fetch(NVIDIA_CHAT_ENDPOINT, {
        method: "POST",
        signal: AbortSignal.timeout(12_000),
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: POS_ASSISTANT_SYSTEM_PROMPT },
            ...trimmedHistory,
          ],
          temperature: 0.25,
          top_p: 0.85,
          max_tokens: 750,
          stream: false,
          chat_template_kwargs: { enable_thinking: false },
        }),
      });

      if (!response.ok) {
        continue;
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const rawContent = data?.choices?.[0]?.message?.content ?? "";
      const cleaned = cleanAssistantReply(rawContent);
      if (cleaned.length > 0) {
        return { reply: cleaned, model, source: "nvidia" };
      }
    } catch {
      // Lanjut otomatis ke model cadangan berikutnya
      continue;
    }
  }

  return {
    reply: buildOfflinePosAnswer(lastUserMsg),
    model: "offline-pos-guide",
    source: "fallback",
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

function parseJsonKeyMap(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return [];
    return Object.values(parsed as Record<string, unknown>).filter(
      (v): v is string => typeof v === "string" && v.trim().length > 0,
    );
  } catch {
    return [];
  }
}

function getAdminKey(): string {
  const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeysRaw) {
    try {
      const parsed = JSON.parse(secretKeysRaw) as Record<string, string>;
      if (parsed && typeof parsed.default === "string" && parsed.default.trim()) {
        return parsed.default.trim();
      }
    } catch {
      // fallback to legacy key
    }
  }
  return (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "").trim();
}

function getValidApiKeys(): Set<string> {
  const keys = new Set<string>();
  const singleEnvVars = [
    Deno.env.get("SUPABASE_ANON_KEY"),
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  ];
  for (const val of singleEnvVars) {
    if (val && val.trim().length > 0) keys.add(val.trim());
  }
  for (const val of parseJsonKeyMap(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"))) {
    keys.add(val.trim());
  }
  for (const val of parseJsonKeyMap(Deno.env.get("SUPABASE_SECRET_KEYS"))) {
    keys.add(val.trim());
  }
  return keys;
}

function isAuthorizedApiKey(req: Request): boolean {
  const validKeys = getValidApiKeys();
  if (validKeys.size === 0) return false;

  const apiKeyHeader = (req.headers.get("apikey") ?? "").trim();
  if (apiKeyHeader && validKeys.has(apiKeyHeader)) return true;

  const authHeader = (req.headers.get("authorization") ?? "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && validKeys.has(token)) return true;
  }

  return false;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signSessionToken(userId: string, role: string): Promise<string> {
  const encoder = new TextEncoder();
  const payload = {
    sub: userId,
    role,
    iat: Math.floor(Date.now() / 1000),
    jti: crypto.randomUUID(),
  };
  const encodedPayload = bytesToBase64Url(encoder.encode(JSON.stringify(payload)));
  const secret =
    (Deno.env.get("JWT_SECRET") ?? "").trim() ||
    getAdminKey() ||
    "hendhys-pos-default-signing-secret";

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    encoder.encode(encodedPayload),
  );
  return `hb.${encodedPayload}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

const supabaseAdmin = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  getAdminKey(),
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  },
);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  const route =
    url.pathname
      .replace(/^\/functions\/v1\/pos-api/, "")
      .replace(/^\/pos-api/, "")
      .replace(/\/+$/, "") || "/";

  // 1. Health & Keep-Alive endpoint (public ping safe)
  if ((route === "/api/health" || route === "/health" || route === "/") && (req.method === "GET" || req.method === "POST")) {
    const { data, error } = await supabaseAdmin.rpc("pos_keepalive_ping");
    return jsonResponse({
      ok: true,
      cloudConnected: !error,
      mode: error ? "error" : "postgresql",
      dbBytes: (data as { dbBytes?: number } | null)?.dbBytes ?? null,
      pingCount: (data as { pingCount?: number } | null)?.pingCount ?? null,
      timestamp: new Date().toISOString(),
    });
  }

  // Semua endpoint data & auth mewajibkan API key project yang valid
  if (!isAuthorizedApiKey(req)) {
    return jsonResponse({ ok: false, message: "API key tidak valid." }, 401);
  }

  // 2. Daftar pengguna berdasarkan role
  if (route === "/api/auth/users" && req.method === "GET") {
    const role = url.searchParams.get("role");
    if (role !== "cashier" && role !== "supervisor") {
      return jsonResponse({ ok: false, message: "Role tidak valid.", users: [] }, 400);
    }

    const { data, error } = await supabaseAdmin.rpc("pos_list_users_by_role", {
      p_role: role,
    });

    if (error) {
      return jsonResponse(
        { ok: false, message: "Gagal memuat daftar pengguna dari PostgreSQL.", users: [] },
        502,
      );
    }

    return jsonResponse({
      ok: true,
      users: Array.isArray(data) ? data : [],
    });
  }

  // 3. Login PIN 6 digit (bcrypt + lockout 30 detik)
  if (route === "/api/auth/login-pin" && req.method === "POST") {
    let body: { userId?: string; role?: string; pin?: string };
    try {
      body = (await req.json()) as { userId?: string; role?: string; pin?: string };
    } catch {
      return jsonResponse(
        { ok: false, code: "INVALID_PIN", message: "Format permintaan tidak valid." },
        400,
      );
    }

    const userId = (body.userId ?? "").trim();
    const role = body.role;
    const pin = (body.pin ?? "").trim();

    if (!userId || (role !== "cashier" && role !== "supervisor") || !/^\d{6}$/.test(pin)) {
      return jsonResponse(
        {
          ok: false,
          code: "INVALID_PIN",
          message: "Data login atau format PIN 6 digit tidak valid.",
        },
        400,
      );
    }

    const { data, error } = await supabaseAdmin.rpc("pos_login_with_pin", {
      p_user_id: userId,
      p_role: role,
      p_pin: pin,
    });

    if (error || !data) {
      return jsonResponse(
        {
          ok: false,
          code: "NETWORK_ERROR",
          message: "Gagal memverifikasi PIN ke PostgreSQL.",
        },
        502,
      );
    }

    const rpc = data as {
      ok?: boolean;
      code?: "INVALID_PIN" | "ACCOUNT_LOCKED";
      message?: string;
      user?: {
        id: string;
        name: string;
        title: string;
        displayLabel: string;
        role: "cashier" | "supervisor";
        avatarUrl?: string;
        initials: string;
      };
      lockedUntilMs?: number;
      retryAfterSec?: number;
      failedAttempts?: number;
      remainingAttempts?: number;
    };

    if (rpc.ok && rpc.user) {
      const token = await signSessionToken(rpc.user.id, rpc.user.role);
      return jsonResponse({
        ok: true,
        session: {
          token,
          user: rpc.user,
          loggedInAt: new Date().toISOString(),
        },
      });
    }

    if (rpc.code === "ACCOUNT_LOCKED") {
      return jsonResponse(
        {
          ok: false,
          code: "ACCOUNT_LOCKED",
          message: rpc.message ?? "Akun terkunci sementara. Silakan tunggu beberapa detik.",
          lockedUntilMs: rpc.lockedUntilMs ?? Date.now() + 30_000,
          retryAfterSec: rpc.retryAfterSec ?? 30,
        },
        423,
      );
    }

    return jsonResponse(
      {
        ok: false,
        code: "INVALID_PIN",
        message: rpc.message ?? "PIN salah.",
        failedAttempts: rpc.failedAttempts ?? 0,
        remainingAttempts: rpc.remainingAttempts ?? 0,
      },
      401,
    );
  }

  // 4. Pull koleksi sinkronisasi & rekap harian permanen
  if (route === "/api/sync/pull" && req.method === "GET") {
    const since = (url.searchParams.get("since") ?? "").trim();

    let collectionsQuery = supabaseAdmin
      .from("pos_sync_collections")
      .select("collection_key,payload,version,device_id,updated_at")
      .order("updated_at", { ascending: true });

    if (since && !Number.isNaN(Date.parse(since))) {
      collectionsQuery = collectionsQuery.gt("updated_at", since);
    }

    const [collectionsRes, summariesRes] = await Promise.all([
      collectionsQuery,
      supabaseAdmin
        .from("daily_sales_summaries")
        .select("*")
        .order("summary_date", { ascending: false })
        .limit(3650),
    ]);

    if (collectionsRes.error) {
      return jsonResponse(
        { ok: false, message: "Gagal menarik data sinkronisasi dari PostgreSQL." },
        502,
      );
    }

    return jsonResponse({
      ok: true,
      serverTime: new Date().toISOString(),
      collections: Array.isArray(collectionsRes.data) ? collectionsRes.data : [],
      dailySummaries:
        !summariesRes.error && Array.isArray(summariesRes.data)
          ? summariesRes.data
          : [],
    });
  }

  // 5. Push perubahan koleksi sinkronisasi & rekap harian permanen
  if (route === "/api/sync/push" && req.method === "POST") {
    let body: {
      deviceId?: string;
      updatedBy?: string;
      changes?: Array<{ key?: string; payload?: unknown }>;
      dailySummaries?: Array<Record<string, unknown>>;
    };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return jsonResponse({ ok: false, message: "Payload JSON tidak valid." }, 400);
    }

    const nowIso = new Date().toISOString();
    const deviceId = (body.deviceId ?? "unknown-device").slice(0, 80);
    const updatedBy = (body.updatedBy ?? "POS Client").slice(0, 100);
    const rawChanges = Array.isArray(body.changes) ? body.changes : [];
    const encoder = new TextEncoder();

    const collectionRows = rawChanges
      .filter((item): item is { key: string; payload: unknown } => {
        return typeof item?.key === "string" && ALLOWED_SYNC_KEYS.has(item.key);
      })
      .map((item) => {
        const normalizedPayload = item.payload === undefined ? null : item.payload;
        const serialized = JSON.stringify(normalizedPayload);
        const recordCount = Array.isArray(normalizedPayload)
          ? normalizedPayload.length
          : normalizedPayload === null
            ? 0
            : 1;
        return {
          collection_key: item.key,
          payload: normalizedPayload,
          record_count: recordCount,
          byte_size: encoder.encode(serialized).length,
          device_id: deviceId,
          updated_by: updatedBy,
          version: Date.now(),
          updated_at: nowIso,
        };
      });

    if (collectionRows.length > 0) {
      const { error } = await supabaseAdmin
        .from("pos_sync_collections")
        .upsert(collectionRows, { onConflict: "collection_key" });

      if (error) {
        return jsonResponse(
          { ok: false, message: "Gagal menyimpan data sinkronisasi ke PostgreSQL." },
          502,
        );
      }
    }

    const rawSummaries = Array.isArray(body.dailySummaries) ? body.dailySummaries : [];
    const summaryRows = rawSummaries
      .filter(
        (row) =>
          typeof row?.summary_date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(row.summary_date),
      )
      .map((row) => ({
        summary_date: row.summary_date as string,
        paid_orders_count: Number(row.paid_orders_count) || 0,
        voided_orders_count: Number(row.voided_orders_count) || 0,
        items_sold_count: Number(row.items_sold_count) || 0,
        gross_sales: Number(row.gross_sales) || 0,
        discount_total: Number(row.discount_total) || 0,
        tax_total: Number(row.tax_total) || 0,
        net_sales: Number(row.net_sales) || 0,
        cash_total: Number(row.cash_total) || 0,
        qris_total: Number(row.qris_total) || 0,
        edc_total: Number(row.edc_total) || 0,
        updated_at: nowIso,
      }));

    if (summaryRows.length > 0) {
      await supabaseAdmin
        .from("daily_sales_summaries")
        .upsert(summaryRows, { onConflict: "summary_date" });
    }

    return jsonResponse({
      ok: true,
      syncedCount: collectionRows.length,
      serverTime: nowIso,
    });
  }

  // 6. Asisten Kasir AI (100% Read-Only, NVIDIA NIM Auto-Fallback + Offline Guide)
  if (route === "/api/assistant/chat" && req.method === "POST") {
    let body: {
      message?: string;
      history?: Array<{ role?: string; content?: string }>;
    };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return jsonResponse({ ok: false, message: "Format permintaan tidak valid." }, 400);
    }

    const message = (body.message ?? "").trim();
    if (!message) {
      return jsonResponse({ ok: false, message: "Pertanyaan tidak boleh kosong." }, 400);
    }

    const historyMessages: Array<{ role: "user" | "assistant"; content: string }> =
      Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is { role: "user" | "assistant"; content: string } =>
                (item?.role === "user" || item?.role === "assistant") &&
                typeof item?.content === "string" &&
                item.content.trim().length > 0,
            )
            .slice(-8)
        : [];

    const conversation = [
      ...historyMessages,
      { role: "user" as const, content: message.slice(0, 1000) },
    ];

    const result = await askNvidiaWithFallback(conversation);

    return jsonResponse({
      ok: true,
      reply: result.reply,
      model: result.model,
      source: result.source,
      keyConfigured: Boolean((Deno.env.get("NVIDIA_API_KEY") ?? "").trim()),
      readOnly: true,
      timestamp: new Date().toISOString(),
    });
  }

  return jsonResponse({ ok: false, message: "Endpoint tidak ditemukan." }, 404);
});

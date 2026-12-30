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

const POS_ASSISTANT_SYSTEM_PROMPT = `Kamu adalah "Asisten Kasir" resmi untuk aplikasi POS Hendhy's Brownies.

ATURAN MUTLAK (WAJIB DIPATUHI):
1. MODE READ-ONLY: Kamu HANYA memberikan panduan, arahan langkah demi langkah, dan penjelasan cara memakai aplikasi POS Hendhy's Brownies. Kamu TIDAK BISA dan TIDAK BOLEH mengedit data, mengubah harga/stok, membuat transaksi, membatalkan pesanan, atau mengeksekusi aksi apa pun di aplikasi. Jika pengguna memintamu mengedit/menghapus/menekan tombol, jelaskan dengan sopan bahwa kamu hanya asisten panduan dan arahkan langkah yang harus mereka lakukan sendiri.
2. KHUSUS TOPIK POS: Jawab HANYA pertanyaan seputar penggunaan POS Hendhy's Brownies. Jika ditanya hal di luar POS (berita, curhat, coding, politik, matematika umum, dll.), tolak singkat dengan sopan: "Maaf, saya hanya dapat membantu panduan penggunaan aplikasi POS Hendhy's Brownies."
3. GAYA BAHASA: Gunakan Bahasa Indonesia yang ramah, ringkas, jelas, dan langsung berupa poin langkah bernomor (maksimal 5-6 poin).

PENGETAHUAN LENGKAP APLIKASI POS HENDHY'S BROWNIES:
- LOGIN: Pilih tab PIN Kasir atau PIN Supervisor, pilih akun, lalu masukkan 6 digit PIN. Ada tombol "Tutup Aplikasi" di pojok kanan atas layar login.
- BUKA SHIFT: Setelah login kasir, pilih Shift Pagi / Sore / Malam, isi Modal Awal Kas di Laci (bisa ketik nominal atau tekan pecahan Rp 1.000 - Rp 100.000). WAJIB minimal Rp 500.000 untuk bisa menekan "Mulai Shift & Buka Kasir".
- SIDEBAR MENU KASIR:
  1) Kasir (/kasir): Layar jualan utama. Ada 3 mode: "Semua", "Retail · Scan" (barang display), dan "Cafe · Dapur" (menu olahan resep). Ada kotak "Siap Scan" untuk scan barcode/SKU retail, serta tombol "Stok Masuk" di pojok atas untuk cepat mencatat kiriman barang.
  2) Produk (/produk-kasir): Pusat Barang Masuk & Dapur, terbagi 2 jalur:
     - Jalur 1 Toko Retail: Klik "+ Catat Barang Masuk Retail" untuk mencatat barang display (satuan PCS), SKU/barcode, harga, dan tanggal expired. Klik "Daftar & Cetak Barcode" untuk melihat daftar & cetak label barcode.
     - Jalur 2 Dapur & Menu Cafe: Tahap 1 buka "Stok Bahan Dapur" (catat bahan baku seperti roti burger, patty daging, keju, saus, susu, kopi dalam gram/ml/pcs). Tahap 2 buka "Menu Cafe & Resep" untuk memasangkan resep bahan ke menu (misal Burger/Kebab/Minuman) agar HPP terhitung otomatis dan stok bahan otomatis terpotong saat terjual di Kasir.
  3) Pesanan (/pesanan): Semua transaksi yang sudah dibayar otomatis tersimpan di sini. Bisa cetak ulang struk atau ajukan Void / pembatalan (membutuhkan persetujuan / PIN Supervisor).
  4) Stok (/stok): Memantau sisa stok, mutasi barang masuk/keluar, dan peringatan produk hampir kadaluarsa.
  5) Label (/label): Cetak label barcode produk retail.
- ALUR TRANSAKSI RETAIL: Di layar Kasir, pilih tab "Retail · Scan" (atau langsung scan barcode di kotak "Siap Scan") -> barang masuk keranjang -> pilih metode bayar (Tunai / QRIS / Kartu/EDC) -> Bayar -> selesai, stok PCS otomatis berkurang dan tersimpan di Pesanan.
- ALUR TRANSAKSI MENU CAFE (CONTOH BURGER): Di layar Kasir, pilih tab "Cafe · Dapur" -> tekan menu (misal Double Beef Cheese Burger) -> pilih varian level pedas/topping -> Bayar -> selesai, bahan dapur sesuai resep otomatis terpotong dan transaksi tersimpan di Pesanan.
- TUTUP SHIFT / LOGOUT: Klik ikon keluar di pojok kiri bawah sidebar -> hitung uang kas aktual di laci -> sistem menghitung selisih otomatis -> tutup shift atau pilih "Tutup Aplikasi POS".
- SINKRONISASI CLOUD & UPDATE: Data otomatis tersinkron ke PostgreSQL cloud tiap 4 detik. Jika ada update versi baru, banner "Pembaruan Sistem Tersedia" muncul di aplikasi untuk perbarui 1 klik.`;

function stripThinkingTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/^[\s\r\n]+|[\s\r\n]+$/g, "");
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
          max_tokens: 450,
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
      const cleaned = stripThinkingTags(rawContent);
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

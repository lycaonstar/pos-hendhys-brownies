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

  return jsonResponse({ ok: false, message: "Endpoint tidak ditemukan." }, 404);
});

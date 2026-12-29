import {
  isSupabaseConfigured,
  jsonResponse,
  signSessionToken,
  supabaseRpc,
  type PagesContext,
} from '../_supabase';

interface LoginPinBody {
  userId?: string;
  role?: 'cashier' | 'supervisor';
  pin?: string;
}

interface LoginRpcResponse {
  ok?: boolean;
  code?: 'INVALID_PIN' | 'ACCOUNT_LOCKED';
  message?: string;
  user?: {
    id: string;
    name: string;
    title: string;
    displayLabel: string;
    role: 'cashier' | 'supervisor';
    avatarUrl?: string;
    initials: string;
  };
  lockedUntilMs?: number;
  retryAfterSec?: number;
  failedAttempts?: number;
  remainingAttempts?: number;
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  if (!isSupabaseConfigured(context.env)) {
    return jsonResponse(
      {
        ok: false,
        code: 'CLOUD_NOT_CONFIGURED',
        message: 'Database cloud belum dikonfigurasi.',
      },
      503,
    );
  }

  let body: LoginPinBody;
  try {
    body = (await context.request.json()) as LoginPinBody;
  } catch {
    return jsonResponse(
      { ok: false, code: 'INVALID_PIN', message: 'Format permintaan tidak valid.' },
      400,
    );
  }

  const userId = (body.userId ?? '').trim();
  const role = body.role;
  const pin = (body.pin ?? '').trim();

  if (!userId || (role !== 'cashier' && role !== 'supervisor') || !/^\d{6}$/.test(pin)) {
    return jsonResponse(
      {
        ok: false,
        code: 'INVALID_PIN',
        message: 'Data login atau format PIN 6 digit tidak valid.',
      },
      400,
    );
  }

  const rpc = await supabaseRpc<LoginRpcResponse>(context.env, 'pos_login_with_pin', {
    p_user_id: userId,
    p_role: role,
    p_pin: pin,
  });

  if (!rpc.ok || !rpc.data) {
    return jsonResponse(
      {
        ok: false,
        code: 'NETWORK_ERROR',
        message: 'Gagal memverifikasi PIN ke server PostgreSQL.',
      },
      502,
    );
  }

  if (rpc.data.ok && rpc.data.user) {
    const token = await signSessionToken(
      rpc.data.user.id,
      rpc.data.user.role,
      context.env.SESSION_SECRET ?? '',
    );

    return jsonResponse({
      ok: true,
      session: {
        token,
        user: rpc.data.user,
        loggedInAt: new Date().toISOString(),
      },
    });
  }

  if (rpc.data.code === 'ACCOUNT_LOCKED') {
    return jsonResponse(
      {
        ok: false,
        code: 'ACCOUNT_LOCKED',
        message:
          rpc.data.message ?? 'Akun terkunci sementara. Silakan tunggu beberapa detik.',
        lockedUntilMs: rpc.data.lockedUntilMs ?? Date.now() + 30_000,
        retryAfterSec: rpc.data.retryAfterSec ?? 30,
      },
      423,
    );
  }

  return jsonResponse(
    {
      ok: false,
      code: 'INVALID_PIN',
      message: rpc.data.message ?? 'PIN salah.',
      failedAttempts: rpc.data.failedAttempts ?? 0,
      remainingAttempts: rpc.data.remainingAttempts ?? 0,
    },
    401,
  );
}

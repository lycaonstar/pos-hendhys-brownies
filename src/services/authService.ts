import type {
  AuthSession,
  LoginPinRequest,
  LoginPinResult,
  PublicUserProfile,
  UserLockoutStatus,
  UserRole,
} from '../types/auth';

export const PIN_LENGTH = 6;
export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 30_000;

const ATTEMPTS_STORAGE_KEY = 'hendhys_pos_pin_attempts';
const USE_MOCK = (import.meta.env.VITE_USE_MOCK ?? 'true') !== 'false';
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const PUBLIC_API_KEY = (import.meta.env.VITE_PUBLIC_API_KEY ?? '').trim();

function buildApiHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    Accept: 'application/json',
    ...(PUBLIC_API_KEY ? { apikey: PUBLIC_API_KEY } : {}),
    ...extra,
  };
}

interface MockUserRecord extends PublicUserProfile {
  pin: string;
}

interface StoredAttemptEntry {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

type StoredAttemptsMap = Record<string, StoredAttemptEntry>;

const MOCK_USERS: readonly MockUserRecord[] = [
  {
    id: 'rina-kasir-1',
    name: 'Rina',
    title: 'Kasir 1',
    displayLabel: 'Rina — Kasir 1',
    role: 'cashier',
    avatarUrl: '/assets/avatar-rina.jpg',
    initials: 'RK',
    pin: '111111',
  },
  {
    id: 'budi-kasir-2',
    name: 'Budi',
    title: 'Kasir 2',
    displayLabel: 'Budi — Kasir 2',
    role: 'cashier',
    initials: 'BK',
    pin: '222222',
  },
  {
    id: 'hendhy-spv-1',
    name: 'Hendhy',
    title: 'Supervisor',
    displayLabel: 'Hendhy — Supervisor',
    role: 'supervisor',
    avatarUrl: '/assets/avatar-hendhy.jpg',
    initials: 'HS',
    pin: '999999',
  },
];

function toPublicProfile(record: MockUserRecord): PublicUserProfile {
  return {
    id: record.id,
    name: record.name,
    title: record.title,
    displayLabel: record.displayLabel,
    role: record.role,
    avatarUrl: record.avatarUrl,
    initials: record.initials,
  };
}

function readAttemptsMap(): StoredAttemptsMap {
  try {
    const raw = window.sessionStorage.getItem(ATTEMPTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return {};
    return parsed as StoredAttemptsMap;
  } catch {
    return {};
  }
}

function writeAttemptsMap(map: StoredAttemptsMap): void {
  try {
    window.sessionStorage.setItem(ATTEMPTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan error kuota/akses storage agar UI tetap berjalan
  }
}

function clearUserAttempts(userId: string): void {
  const map = readAttemptsMap();
  if (userId in map) {
    delete map[userId];
    writeAttemptsMap(map);
  }
}

export function getUserLockoutStatus(userId: string): UserLockoutStatus {
  const map = readAttemptsMap();
  const entry = map[userId];
  if (!entry) {
    return { failedAttempts: 0, lockedUntilMs: null, remainingLockSec: 0 };
  }

  const now = Date.now();
  if (entry.lockedUntilMs !== null) {
    if (now >= entry.lockedUntilMs) {
      clearUserAttempts(userId);
      return { failedAttempts: 0, lockedUntilMs: null, remainingLockSec: 0 };
    }
    const remainingLockSec = Math.ceil((entry.lockedUntilMs - now) / 1000);
    return {
      failedAttempts: entry.failedAttempts,
      lockedUntilMs: entry.lockedUntilMs,
      remainingLockSec,
    };
  }

  return {
    failedAttempts: entry.failedAttempts,
    lockedUntilMs: null,
    remainingLockSec: 0,
  };
}

export function getMockUsersByRole(role: UserRole): PublicUserProfile[] {
  return MOCK_USERS.filter((u) => u.role === role).map(toPublicProfile);
}

export async function getUsersByRole(role: UserRole): Promise<PublicUserProfile[]> {
  if (USE_MOCK) {
    return getMockUsersByRole(role);
  }

  try {
    const response = await fetch(`${API_BASE}/api/auth/users?role=${encodeURIComponent(role)}`, {
      method: 'GET',
      headers: buildApiHeaders(),
    });

    if (response.status === 503) {
      return getMockUsersByRole(role);
    }

    if (!response.ok) {
      throw new Error('Gagal memuat daftar pengguna dari server.');
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('application/json')) {
      return getMockUsersByRole(role);
    }

    const data = (await response.json()) as { users: PublicUserProfile[] };
    return data.users;
  } catch {
    return getMockUsersByRole(role);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function createMockToken(userId: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `mock.${userId}.${randomPart}`;
}

export async function loginWithPin(request: LoginPinRequest): Promise<LoginPinResult> {
  if (!USE_MOCK) {
    let fallbackToMock = false;
    try {
      const response = await fetch(`${API_BASE}/api/auth/login-pin`, {
        method: 'POST',
        headers: buildApiHeaders({
          'Content-Type': 'application/json',
        }),
        body: JSON.stringify(request),
      });

      const contentType = response.headers.get('content-type') ?? '';
      if (response.status === 503 || !contentType.toLowerCase().includes('application/json')) {
        fallbackToMock = true;
      } else {
        const payload = (await response.json()) as LoginPinResult & { code?: string };
        if (payload.code === 'CLOUD_NOT_CONFIGURED') {
          fallbackToMock = true;
        } else {
          return payload;
        }
      }
    } catch {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: 'Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.',
      };
    }

    if (!fallbackToMock) {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: 'Tidak dapat memverifikasi PIN saat ini.',
      };
    }
  }

  // Simulasi latensi ringan agar spinner verifikasi terasa natural
  await wait(220);

  const lockout = getUserLockoutStatus(request.userId);
  if (lockout.lockedUntilMs !== null && lockout.remainingLockSec > 0) {
    return {
      ok: false,
      code: 'ACCOUNT_LOCKED',
      message: `Akun terkunci sementara. Coba lagi dalam ${lockout.remainingLockSec} detik.`,
      lockedUntilMs: lockout.lockedUntilMs,
      retryAfterSec: lockout.remainingLockSec,
    };
  }

  const matched = MOCK_USERS.find(
    (u) => u.id === request.userId && u.role === request.role,
  );

  if (!matched || matched.pin !== request.pin) {
    const map = readAttemptsMap();
    const nextAttempts = (map[request.userId]?.failedAttempts ?? 0) + 1;

    if (nextAttempts >= MAX_PIN_ATTEMPTS) {
      const lockedUntilMs = Date.now() + LOCKOUT_DURATION_MS;
      const retryAfterSec = Math.ceil(LOCKOUT_DURATION_MS / 1000);
      map[request.userId] = { failedAttempts: nextAttempts, lockedUntilMs };
      writeAttemptsMap(map);

      return {
        ok: false,
        code: 'ACCOUNT_LOCKED',
        message: `Terlalu banyak percobaan salah. Coba lagi dalam ${retryAfterSec} detik.`,
        lockedUntilMs,
        retryAfterSec,
      };
    }

    map[request.userId] = { failedAttempts: nextAttempts, lockedUntilMs: null };
    writeAttemptsMap(map);

    const remainingAttempts = MAX_PIN_ATTEMPTS - nextAttempts;
    return {
      ok: false,
      code: 'INVALID_PIN',
      message: `PIN salah. Sisa ${remainingAttempts} percobaan.`,
      failedAttempts: nextAttempts,
      remainingAttempts,
    };
  }

  clearUserAttempts(request.userId);

  const session: AuthSession = {
    token: createMockToken(matched.id),
    user: toPublicProfile(matched),
    loggedInAt: new Date().toISOString(),
  };

  return { ok: true, session };
}

export function verifySupervisorPin(pin: string): PublicUserProfile | null {
  const matched = MOCK_USERS.find((u) => u.role === 'supervisor' && u.pin === pin);
  return matched ? toPublicProfile(matched) : null;
}

export const isMockAuthEnabled = USE_MOCK;

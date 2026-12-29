export type UserRole = 'cashier' | 'supervisor';

export interface PublicUserProfile {
  id: string;
  name: string;
  title: string;
  displayLabel: string;
  role: UserRole;
  avatarUrl?: string;
  initials: string;
}

export type AuthenticatedUser = PublicUserProfile;

export interface AuthSession {
  token: string;
  user: AuthenticatedUser;
  loggedInAt: string;
}

export interface LoginPinRequest {
  userId: string;
  role: UserRole;
  pin: string;
}

export type LoginPinResult =
  | {
      ok: true;
      session: AuthSession;
    }
  | {
      ok: false;
      code: 'INVALID_PIN';
      message: string;
      failedAttempts: number;
      remainingAttempts: number;
    }
  | {
      ok: false;
      code: 'ACCOUNT_LOCKED';
      message: string;
      lockedUntilMs: number;
      retryAfterSec: number;
    }
  | {
      ok: false;
      code: 'NETWORK_ERROR';
      message: string;
    };

export interface UserLockoutStatus {
  failedAttempts: number;
  lockedUntilMs: number | null;
  remainingLockSec: number;
}

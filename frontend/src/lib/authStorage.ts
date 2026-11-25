import type { Session } from '../types/auth';

const STORAGE_KEY = 'gdcms.auth.session';

/** Decode the JWT `exp` claim without verifying the signature (display only). */
function decodeTokenExpiry(token: string): number | null {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) {
      return null;
    }

    const normalized = payloadPart
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    const padded = normalized.padEnd(
      Math.ceil(normalized.length / 4) * 4,
      '=',
    );
    const payload = JSON.parse(atob(padded)) as { exp?: number };

    return typeof payload.exp === 'number'
      ? payload.exp * 1000
      : null;
  } catch {
    return null;
  }
}

export function createSession(
  token: string,
  user: Session['user'],
): Session {
  return {
    accessToken: token,
    user,
    expiresAt: decodeTokenExpiry(token),
  };
}

export function readSession(): Session | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<Session>;
    if (
      typeof parsed.accessToken !== 'string' ||
      !parsed.accessToken ||
      !parsed.user ||
      typeof parsed.user.username !== 'string'
    ) {
      clearSession();
      return null;
    }

    const expiresAt =
      typeof parsed.expiresAt === 'number'
        ? parsed.expiresAt
        : decodeTokenExpiry(parsed.accessToken);

    if (expiresAt !== null && expiresAt <= Date.now()) {
      clearSession();
      return null;
    }

    return {
      accessToken: parsed.accessToken,
      user: parsed.user as Session['user'],
      expiresAt,
    };
  } catch {
    clearSession();
    return null;
  }
}

export function writeSession(session: Session): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

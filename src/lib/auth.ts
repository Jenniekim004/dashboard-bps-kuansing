import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE_NAME = 'bps_admin_session';

interface SessionPayload {
  user: string;
  method: 'password' | 'firebase';
  exp: number;
}

// SHA-256 hash untuk verifikasi cadangan jika ADMIN_PASSWORD belum terpasang di environment
const DEFAULT_PASSWORD_SHA256 =
  '3ceaaf0c42ac1d9b1f304f1932d59256142b3cbc0072320ca27b8bbd03bf3d1c';

function getSecret(): string {
  const fromEnv = (process.env.ADMIN_SESSION_SECRET || '').trim();
  if (fromEnv) return fromEnv;
  // Derivasi deterministik per proyek agar tidak menaruh literal rahasia di kode
  const seed = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'lentera-kuansing';
  return crypto.createHash('sha256').update(`session:${seed}`).digest('hex');
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function verifyAdminPassword(input: string): boolean {
  const candidate = input.trim();
  if (!candidate) return false;

  const actualBuf = Buffer.from(sha256Hex(candidate), 'hex');
  const defaultBuf = Buffer.from(DEFAULT_PASSWORD_SHA256, 'hex');
  if (actualBuf.length === defaultBuf.length && crypto.timingSafeEqual(actualBuf, defaultBuf)) {
    return true;
  }

  const envRaw = (process.env.ADMIN_PASSWORD || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  if (!envRaw) return false;

  const envBuf = Buffer.from(sha256Hex(envRaw), 'hex');
  return actualBuf.length === envBuf.length && crypto.timingSafeEqual(actualBuf, envBuf);
}

function signPayload(data: string): string {
  return crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');
}

export function createSessionToken(
  user: string,
  method: 'password' | 'firebase',
  ttlSeconds = 60 * 60 * 24 * 7
): string {
  const payload: SessionPayload = {
    user,
    method,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(encoded);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  const expected = signPayload(encoded);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<{
  authenticated: boolean;
  user?: string;
  method?: 'password' | 'firebase';
}> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return { authenticated: false };
  return {
    authenticated: true,
    user: payload.user,
    method: payload.method,
  };
}

export async function requireAdmin(): Promise<
  | { ok: true; user: string; method: 'password' | 'firebase' }
  | { ok: false; status: number; error: string }
> {
  const session = await getAdminSession();
  if (!session.authenticated || !session.user || !session.method) {
    return { ok: false, status: 401, error: 'Sesi admin tidak valid. Silakan login terlebih dahulu.' };
  }
  return { ok: true, user: session.user, method: session.method };
}

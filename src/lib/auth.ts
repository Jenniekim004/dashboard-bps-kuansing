import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const ADMIN_COOKIE_NAME = 'bps_admin_session';

interface SessionPayload {
  user: string;
  method: 'password' | 'firebase' | 'supabase';
  exp: number;
}

function getSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    'bps-kuansing-2026-fallback-secret-key-change-in-env'
  );
}

export function getAdminPassword(): string {
  const raw = (process.env.ADMIN_PASSWORD || 'bpskuansing2026').trim();
  return raw.replace(/^["']|["']$/g, '').trim() || 'bpskuansing2026';
}

function signPayload(data: string): string {
  return crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');
}

export function createSessionToken(
  user: string,
  method: 'password' | 'firebase' | 'supabase',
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
  method?: 'password' | 'firebase' | 'supabase';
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
  | { ok: true; user: string; method: 'password' | 'firebase' | 'supabase' }
  | { ok: false; status: number; error: string }
> {
  const session = await getAdminSession();
  if (!session.authenticated || !session.user || !session.method) {
    return { ok: false, status: 401, error: 'Sesi admin tidak valid. Silakan login terlebih dahulu.' };
  }
  return { ok: true, user: session.user, method: session.method };
}

import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, createSessionToken, getAdminPassword } from '@/lib/auth';
import { getFirebaseClientConfig, isFirebaseConfigured } from '@/lib/firebase';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: 'password' | 'firebase';
      email?: string;
      password?: string;
    };

    const mode = body.mode || (body.email ? 'firebase' : 'password');
    const password = String(body.password || '').trim();
    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://');

    const issueCookie = (user: string, method: 'password' | 'firebase') => {
      const token = createSessionToken(user, method);
      const res = NextResponse.json({ ok: true, user, method });
      res.cookies.set(ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    };

    if (mode === 'firebase') {
      if (!isFirebaseConfigured()) {
        return NextResponse.json(
          { error: 'Firebase belum dikonfigurasi. Gunakan login Password Admin.' },
          { status: 400 }
        );
      }
      const email = String(body.email || '').trim();
      if (!email || !password) {
        return NextResponse.json({ error: 'Email dan password wajib diisi.' }, { status: 400 });
      }
      const apiKey = getFirebaseClientConfig().apiKey;
      const fbRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, returnSecureToken: true }),
        }
      );
      const fbJson = (await fbRes.json()) as {
        email?: string;
        error?: { message?: string };
      };
      if (!fbRes.ok || !fbJson.email) {
        const msg = fbJson.error?.message || 'Email atau password Firebase salah.';
        return NextResponse.json(
          {
            error:
              msg === 'CONFIGURATION_NOT_FOUND'
                ? 'Firebase Authentication belum diaktifkan. Aktifkan Email/Password di Firebase Console → Authentication, atau login pakai tab Password Admin.'
                : `Login Firebase gagal: ${msg}`,
          },
          { status: 401 }
        );
      }
      return issueCookie(fbJson.email, 'firebase');
    }

    if (!password || password !== getAdminPassword()) {
      return NextResponse.json({ error: 'Password Admin salah.' }, { status: 401 });
    }

    return issueCookie('Admin BPS Kuansing', 'password');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal login' },
      { status: 500 }
    );
  }
}

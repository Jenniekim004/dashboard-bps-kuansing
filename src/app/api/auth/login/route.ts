import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_COOKIE_NAME, createSessionToken, getAdminPassword } from '@/lib/auth';
import { getFirebaseClientConfig, isFirebaseConfigured } from '@/lib/firebase';
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: 'password' | 'firebase' | 'supabase';
      email?: string;
      password?: string;
    };

    const mode = body.mode || (body.email ? 'firebase' : 'password');
    const password = String(body.password || '').trim();
    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://');

    const issueCookie = (user: string, method: 'password' | 'firebase' | 'supabase') => {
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
                ? 'Firebase Authentication belum diaktifkan. Aktifkan Email/Password di Firebase Console → Build → Authentication, atau login pakai tab Password Admin.'
                : `Login Firebase gagal: ${msg}`,
          },
          { status: 401 }
        );
      }
      return issueCookie(fbJson.email, 'firebase');
    }

    if (mode === 'supabase') {
      if (!isSupabaseConfigured()) {
        return NextResponse.json(
          { error: 'Supabase belum dikonfigurasi. Gunakan login Password Admin atau Firebase.' },
          { status: 400 }
        );
      }
      const email = String(body.email || '').trim();
      if (!email || !password) {
        return NextResponse.json({ error: 'Email dan password wajib diisi.' }, { status: 400 });
      }
      const supabase = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
        auth: { persistSession: false },
      });
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message || 'Email atau password salah.' },
          { status: 401 }
        );
      }
      return issueCookie(data.user.email || email, 'supabase');
    }

    // Mode Password Admin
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

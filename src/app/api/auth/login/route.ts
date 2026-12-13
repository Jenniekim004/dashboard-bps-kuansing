import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { ADMIN_COOKIE_NAME, createSessionToken, getAdminPassword } from '@/lib/auth';
import { getSupabaseAnonKey, getSupabaseUrl, isSupabaseConfigured } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      mode?: 'password' | 'supabase';
      email?: string;
      password?: string;
    };

    const mode = body.mode || (body.email ? 'supabase' : 'password');
    const password = String(body.password || '').trim();
    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://');

    if (mode === 'supabase') {
      if (!isSupabaseConfigured()) {
        return NextResponse.json(
          { error: 'Supabase belum dikonfigurasi di .env.local. Gunakan login Password Admin.' },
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
          { error: error?.message || 'Email atau password Supabase salah.' },
          { status: 401 }
        );
      }
      const token = createSessionToken(data.user.email || email, 'supabase');
      const res = NextResponse.json({ ok: true, user: data.user.email || email, method: 'supabase' });
      res.cookies.set(ADMIN_COOKIE_NAME, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: isHttps,
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    // Mode Password Admin
    if (!password || password !== getAdminPassword()) {
      return NextResponse.json({ error: 'Password Admin salah.' }, { status: 401 });
    }

    const token = createSessionToken('Admin BPS Kuansing', 'password');
    const res = NextResponse.json({ ok: true, user: 'Admin BPS Kuansing', method: 'password' });
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal login' },
      { status: 500 }
    );
  }
}

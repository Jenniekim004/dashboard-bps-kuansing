import { NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, createSessionToken, verifyAdminPassword } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      password?: string;
    };

    const password = String(body.password || '').trim();
    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://');

    if (!verifyAdminPassword(password)) {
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

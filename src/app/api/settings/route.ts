import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { saveSettings } from '@/lib/store';

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const bundle = await saveSettings(body);
    return NextResponse.json({ ok: true, bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan' },
      { status: 500 }
    );
  }
}

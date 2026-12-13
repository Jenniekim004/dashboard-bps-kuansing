import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { importDashboardBundle } from '@/lib/store';

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const bundle = await importDashboardBundle(body);
    return NextResponse.json({ ok: true, bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengimpor konfigurasi' },
      { status: 500 }
    );
  }
}

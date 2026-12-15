import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { syncAllMediaToFirebase } from '@/lib/store';

export async function POST() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const result = await syncAllMediaToFirebase();
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyinkronkan media ke Firebase' },
      { status: 500 }
    );
  }
}

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { seedToSupabase } from '@/lib/store';

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = (await req.json().catch(() => ({}))) as { uploadLocalAssets?: boolean };
    const result = await seedToSupabase({
      uploadLocalAssets: Boolean(body.uploadLocalAssets),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal sinkronisasi ke Supabase' },
      { status: 500 }
    );
  }
}

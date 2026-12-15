import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { migrateAllToFirebase } from '@/lib/store';

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = (await req.json().catch(() => ({}))) as {
      source?: 'supabase' | 'current';
      copyFilesToFirebaseStorage?: boolean;
    };
    const result = await migrateAllToFirebase({
      source: body.source || 'supabase',
      copyFilesToFirebaseStorage: Boolean(body.copyFilesToFirebaseStorage),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal migrasi ke Firebase Firestore' },
      { status: 500 }
    );
  }
}

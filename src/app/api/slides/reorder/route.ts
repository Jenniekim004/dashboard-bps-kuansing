import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { reorderSlides } from '@/lib/store';

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { orderedIds } = (await req.json()) as { orderedIds: string[] };
    if (!Array.isArray(orderedIds)) {
      return NextResponse.json({ error: 'orderedIds harus berupa array' }, { status: 400 });
    }
    const slides = await reorderSlides(orderedIds);
    return NextResponse.json({ ok: true, slides });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengubah urutan slide' },
      { status: 500 }
    );
  }
}

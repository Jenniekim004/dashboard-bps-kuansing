import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { deleteAzanSchedule, upsertAzanSchedule } from '@/lib/store';

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = (await req.json()) as {
      date: string;
      zuhur: string;
      ashar: string;
      notes?: string;
    };
    if (!body.date || !/^\d{4}-\d{2}-\d{2}$/.test(body.date)) {
      return NextResponse.json(
        { error: 'Format tanggal harus YYYY-MM-DD' },
        { status: 400 }
      );
    }
    const azanSchedules = await upsertAzanSchedule(body.date, {
      zuhur: String(body.zuhur || '').trim(),
      ashar: String(body.ashar || '').trim(),
      notes: body.notes ? String(body.notes) : '',
    });
    return NextResponse.json({ ok: true, azanSchedules });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan jadwal azan' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const { searchParams } = new URL(req.url);
    const date = searchParams.get('date') || '';
    if (!date) {
      return NextResponse.json({ error: 'Parameter date wajib diisi' }, { status: 400 });
    }
    const azanSchedules = await deleteAzanSchedule(date);
    return NextResponse.json({ ok: true, azanSchedules });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menghapus jadwal azan' },
      { status: 500 }
    );
  }
}

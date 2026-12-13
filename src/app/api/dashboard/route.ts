import { NextResponse } from 'next/server';
import { getDashboardBundle } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const bundle = await getDashboardBundle();
    return NextResponse.json(bundle, {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memuat data dashboard' },
      { status: 500 }
    );
  }
}

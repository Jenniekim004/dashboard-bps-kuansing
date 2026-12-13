import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { createSlide, getDashboardBundle } from '@/lib/store';
import type { SlideConfig } from '@/types/dashboard';

export const dynamic = 'force-dynamic';

export async function GET() {
  const bundle = await getDashboardBundle();
  return NextResponse.json({ slides: bundle.slides });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = (await req.json()) as Partial<SlideConfig>;
    const stamp = Date.now().toString(36);
    const baseSlug = (body.slug || body.title || 'custom-slide')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const id = body.id || `slide-${baseSlug || 'custom'}-${stamp}`;
    const slug = `${baseSlug || 'custom'}-${stamp}`;

    const created = await createSlide({
      id,
      slug,
      type: body.type || 'custom',
      title: body.title || 'Slide Custom Baru',
      subtitle: body.subtitle || '',
      enabled: body.enabled !== false,
      sortOrder: body.sortOrder,
      durationSec: Number(body.durationSec || 12),
      content: body.content || {
        layout: 'hero-image',
        badge: '📢 INFORMASI TERBARU · BPS KUANTAN SINGINGI',
        heading: 'Judul Slide Baru',
        highlight: 'BPS Kuansing',
        body: 'Tambahkan informasi, pengumuman, atau konten visual baru di sini.',
        mediaUrl: '',
        mediaFit: 'contain',
        ctaText: '',
        ctaUrl: 'kuansingkab.bps.go.id',
        cards: [],
      },
      styleOverride: body.styleOverride || {},
    });

    return NextResponse.json({ ok: true, slide: created });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menambah slide' },
      { status: 500 }
    );
  }
}

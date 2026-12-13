import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { createMediaAsset, getDashboardBundle } from '@/lib/store';
import type { MediaCategory } from '@/types/dashboard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get('category');
  const bundle = await getDashboardBundle();
  const items = category
    ? bundle.mediaAssets.filter((m) => m.category === category)
    : bundle.mediaAssets;
  return NextResponse.json({ mediaAssets: items });
}

export async function POST(req: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = (await req.json()) as {
      category: MediaCategory;
      label?: string;
      title?: string;
      description?: string;
      fileName?: string;
      fileUrl: string;
      storagePath?: string;
      mimeType?: string;
      fileSize?: number;
      metadata?: Record<string, unknown>;
      sortOrder?: number;
      isActive?: boolean;
    };

    if (!body.category || !body.fileUrl) {
      return NextResponse.json(
        { error: 'category dan fileUrl wajib diisi.' },
        { status: 400 }
      );
    }

    const asset = await createMediaAsset({
      category: body.category,
      label: body.label || body.title || body.fileName || '',
      title: body.title || body.label || body.fileName || 'Media Baru',
      description: body.description || '',
      fileName: body.fileName || '',
      fileUrl: body.fileUrl,
      storagePath: body.storagePath || '',
      mimeType: body.mimeType || '',
      fileSize: Number(body.fileSize || 0),
      metadata: body.metadata || {},
      sortOrder: Number(body.sortOrder || 0),
      isActive: body.isActive !== false,
    });

    return NextResponse.json({ ok: true, asset });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan media' },
      { status: 500 }
    );
  }
}

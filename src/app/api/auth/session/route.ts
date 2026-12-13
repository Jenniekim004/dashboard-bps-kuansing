import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { isSupabaseAdminConfigured, isSupabaseConfigured } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  return NextResponse.json({
    ...session,
    supabaseConfigured: isSupabaseConfigured(),
    supabaseAdminConfigured: isSupabaseAdminConfigured(),
  });
}

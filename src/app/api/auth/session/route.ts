import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/auth';
import { getFirebaseClientConfig, isFirebaseConfigured } from '@/lib/firebase';
import { isFirebaseAdminConfigured } from '@/lib/firebase-admin';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getAdminSession();
  return NextResponse.json({
    ...session,
    firebaseConfigured: isFirebaseConfigured(),
    firebaseAdminConfigured: isFirebaseAdminConfigured(),
    firebaseProjectId: getFirebaseClientConfig().projectId || null,
  });
}

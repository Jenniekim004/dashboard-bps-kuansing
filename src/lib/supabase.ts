import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function getSupabaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
}

export function getSupabaseAnonKey(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
}

export function getSupabaseServiceKey(): string {
  return (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
}

export function getSupabaseBucket(): string {
  return (process.env.NEXT_PUBLIC_SUPABASE_BUCKET || 'dashboard-media').trim();
}

export function isSupabaseConfigured(): boolean {
  const url = getSupabaseUrl();
  const anon = getSupabaseAnonKey();
  return (
    Boolean(url) &&
    Boolean(anon) &&
    url.startsWith('https://') &&
    !url.includes('YOUR_PROJECT_REF') &&
    !anon.includes('YOUR_SUPABASE')
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const serviceKey = getSupabaseServiceKey();
  return (
    isSupabaseConfigured() &&
    Boolean(serviceKey) &&
    !serviceKey.includes('YOUR_SUPABASE')
  );
}

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === 'undefined') return null;
  if (!isSupabaseConfigured()) return null;
  if (!browserClient) {
    browserClient = createClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      realtime: {
        params: {
          eventsPerSecond: 4,
        },
      },
    });
  }
  return browserClient;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) return null;
  return createClient(getSupabaseUrl(), getSupabaseServiceKey(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function getSupabaseServerReadClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const key = isSupabaseAdminConfigured()
    ? getSupabaseServiceKey()
    : getSupabaseAnonKey();
  return createClient(getSupabaseUrl(), key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

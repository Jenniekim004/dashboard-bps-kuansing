import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^["']|["']$/g, '').trim();
}

export function getSupabaseUrl(): string {
  return cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function getSupabaseAnonKey(): string {
  return cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function getSupabaseServiceKey(): string {
  return cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getSupabaseBucket(): string {
  return cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_BUCKET) || 'dashboard-media';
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
    !serviceKey.includes('YOUR_SUPABASE') &&
    !serviceKey.includes('ISI_SECRET_KEY')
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

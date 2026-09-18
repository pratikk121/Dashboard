import { createClient, SupabaseClient } from '@supabase/supabase-js';

let supabaseBrowserClient: SupabaseClient | null = null;

/**
 * Returns a client-safe Supabase instance using the public anonymous key.
 * 
 * SECURITY:
 * - Uses ONLY client-safe environment variables (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY).
 * - NEVER imports or exposes SUPABASE_SERVICE_ROLE_KEY or GATEWAY_API_KEY.
 * - Respects Row Level Security (RLS) public SELECT policies defined in lib/schema.sql.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (
    !supabaseUrl ||
    !anonKey ||
    anonKey === 'your-supabase-anon-public-key' ||
    supabaseUrl.includes('placeholder')
  ) {
    return null;
  }

  if (!supabaseBrowserClient) {
    supabaseBrowserClient = createClient(supabaseUrl, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }

  return supabaseBrowserClient;
}

/**
 * Checks whether client-side Supabase Realtime is configured and available.
 */
export function isRealtimeConfigured(): boolean {
  if (typeof window === 'undefined') return false;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return Boolean(
    supabaseUrl &&
    anonKey &&
    anonKey !== 'your-supabase-anon-public-key' &&
    !supabaseUrl.includes('placeholder')
  );
}

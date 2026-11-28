import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

export const DEFAULT_SUPABASE_URL = 'https://tmpawrkiowvnoyyhptfv.supabase.co';
export const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_XYjGla5BY-X6ZIiyV4F_cA_YwQS6JH7';

const envUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabaseUrl =
  envUrl && !envUrl.includes('placeholder')
    ? envUrl
    : DEFAULT_SUPABASE_URL;

export const supabaseAnonKey =
  envKey && !envKey.includes('placeholder')
    ? envKey
    : DEFAULT_SUPABASE_ANON_KEY;

export function isLiveSupabaseAvailable(): boolean {
  return Boolean(supabaseUrl && !supabaseUrl.includes('placeholder'));
}

/**
 * Standard client instance configured with anon public key.
 * All public interactions operate through this client under RLS rules.
 */
export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

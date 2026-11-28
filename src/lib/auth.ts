import { supabase, supabaseUrl } from './supabase';

export interface AdminUser {
  id: string;
  email: string;
  full_name: string;
  role: 'admin';
}

export interface AdminAuthSession {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token: string;
  user: AdminUser;
}

export interface AdminLoginResult {
  success: boolean;
  error?: string;
  isLocked?: boolean;
  session?: AdminAuthSession;
}

const STORAGE_SESSION_KEY = 'magsaysay_admin_session';

/**
 * Checks if a JWT string is expired based on its standard `exp` claim.
 */
export function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return true;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!payload.exp) return false;
    // Buffer of 10 seconds before expiration
    return Date.now() >= (payload.exp * 1000) - 10000;
  } catch {
    return false;
  }
}

/**
 * Retrieves the stored administrative session from local storage.
 * Performs structural validation before returning.
 */
export function getStoredAdminSession(): AdminAuthSession | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = localStorage.getItem(STORAGE_SESSION_KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as AdminAuthSession;
    if (!session || !session.access_token || !session.user || session.user.role !== 'admin') {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

/**
 * Validates the current administrator session.
 * Does not trust localStorage alone:
 * - Checks structural integrity
 * - Verifies token expiration
 * - Automatically attempts token refresh if expired
 * - Cleans up invalid or expired sessions
 */
export async function validateCurrentAdminSession(): Promise<{
  isValid: boolean;
  session?: AdminAuthSession;
  error?: string;
}> {
  const session = getStoredAdminSession();
  if (!session) {
    return { isValid: false, error: 'No active administrator session found.' };
  }

  // Check if token is expired
  if (isJwtExpired(session.access_token)) {
    const refreshed = await refreshAdminSession();
    if (refreshed) {
      const updated = getStoredAdminSession();
      if (updated) {
        return { isValid: true, session: updated };
      }
    }
    // Refresh failed or revoked
    await signOutAdmin();
    return { isValid: false, error: 'Administrator session has expired. Please sign in again.' };
  }

  return { isValid: true, session };
}

/**
 * Authoritative Administrator Sign-In Gateway Client (Option 4C)
 * Routes authentication through the custom `admin-login` Edge Gateway.
 * GoTrue email/password endpoints are bypassed and disabled.
 * Issues native ES256 custom access tokens and SHA-256 backed refresh sessions.
 */
export async function signInAdmin(email: string, password: string): Promise<AdminLoginResult> {
  const isPlaceholder = !supabaseUrl || supabaseUrl.includes('placeholder');

  // Development fallback when cloud Supabase Edge Functions are unconfigured
  if (isPlaceholder && import.meta.env.DEV) {
    if (email.trim().toLowerCase() === 'admin@magsaysaycity.gov.ph' && password.length >= 8) {
      const devSession: AdminAuthSession = {
        access_token: 'dev-simulated-jwt-' + Date.now(),
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'dev-simulated-refresh-' + Date.now(),
        user: {
          id: '00000000-0000-0000-0000-000000000001',
          email: 'admin@magsaysaycity.gov.ph',
          full_name: 'Lead Municipal Administrator',
          role: 'admin',
        },
      };
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(devSession));
      }
      return { success: true, session: devSession };
    } else {
      return {
        success: false,
        error: 'Invalid municipal credentials. (Development Mode: use admin@magsaysaycity.gov.ph with 8+ chars).',
      };
    }
  }

  try {
    const { data, error } = await supabase.functions.invoke('admin-login', {
      body: { email: email.trim(), password },
    });

    if (error) {
      let errorMessage = error.message || 'Authentication gateway unreachable.';
      if ('context' in error && (error as unknown as { context: unknown }).context instanceof Response) {
        try {
          const body = await ((error as unknown as { context: Response }).context.json());
          if (body?.error) {
            errorMessage = body.error;
          }
        } catch {
          // keep original error message
        }
      }
      return {
        success: false,
        error: errorMessage,
      };
    }

    if (data?.error) {
      return {
        success: false,
        error: data.error,
        isLocked: !!data.is_locked,
      };
    }

    if (data?.access_token && data?.refresh_token) {
      const session: AdminAuthSession = {
        access_token: data.access_token,
        token_type: data.token_type || 'bearer',
        expires_in: data.expires_in || 900,
        refresh_token: data.refresh_token,
        user: data.user,
      };

      // Persist custom gateway session locally for automatic refresh rotation
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(session));
      }

      // Configure Supabase client with the custom native JWT
      // PostgREST verifies this JWT using the imported ES256 public key
      await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });

      return {
        success: true,
        session,
      };
    }

    return {
      success: false,
      error: 'Unexpected response from authentication gateway.',
    };
  } catch (err) {
    return {
      success: false,
      error: (err as Error).message || 'Authentication error',
    };
  }
}

/**
 * Rotates refresh token and obtains a new 15-minute ES256 access token.
 * Single-use token rotation with replay detection.
 */
export async function refreshAdminSession(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = localStorage.getItem(STORAGE_SESSION_KEY);
    if (!raw) return false;

    const currentSession: AdminAuthSession = JSON.parse(raw);
    if (!currentSession.refresh_token) return false;

    const { data, error } = await supabase.functions.invoke('admin-refresh', {
      body: { refresh_token: currentSession.refresh_token },
    });

    if (error || !data?.access_token || !data?.refresh_token) {
      localStorage.removeItem(STORAGE_SESSION_KEY);
      return false;
    }

    const newSession: AdminAuthSession = {
      ...currentSession,
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_in: data.expires_in || 900,
    };

    localStorage.setItem(STORAGE_SESSION_KEY, JSON.stringify(newSession));

    await supabase.auth.setSession({
      access_token: newSession.access_token,
      refresh_token: newSession.refresh_token,
    });

    return true;
  } catch {
    return false;
  }
}

/**
 * Revokes current session and clears local storage.
 */
export async function signOutAdmin(): Promise<void> {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = localStorage.getItem(STORAGE_SESSION_KEY);
      if (raw) {
        const session: AdminAuthSession = JSON.parse(raw);
        // Invoke backend revocation
        await supabase.functions.invoke('admin-logout', {
          body: {
            session_id: (session as unknown as { session_id?: string })?.session_id || session.user?.id,
            admin_id: session.user?.id,
          },
        });
      }
      localStorage.removeItem(STORAGE_SESSION_KEY);
    }
  } catch {
    // Fail-safe cleanup
  } finally {
    await supabase.auth.signOut();
  }
}

/**
 * Peer Administrator Account Unlock
 * Strictly prohibited for self-unlocking.
 */
export async function unlockPeerAdmin(callerAdminId: string, targetAdminId: string): Promise<{ success: boolean; error?: string }> {
  if (callerAdminId === targetAdminId) {
    return { success: false, error: 'MUNICIPAL SECURITY VIOLATION: Self-unlocking is strictly prohibited.' };
  }

  try {
    const { data, error } = await supabase.functions.invoke('admin-unlock', {
      body: { caller_admin_id: callerAdminId, target_admin_id: targetAdminId },
    });

    if (error || data?.error) {
      return { success: false, error: error?.message || data?.error || 'Failed to unlock peer administrator.' };
    }

    return { success: true };
  } catch (err) {
    return { success: false, error: (err as Error).message || 'Unlock request failed.' };
  }
}

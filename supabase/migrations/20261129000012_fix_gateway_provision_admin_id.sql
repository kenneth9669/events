-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261129000012_fix_gateway_provision_admin_id.sql
-- Description: Fix administrator profile ID provisioning:
--   1. Drop legacy GoTrue auth.users foreign key constraint from admin_profiles
--      if present, as Option 4C architecture decouples admin identities from auth.users.
--   2. Add DEFAULT gen_random_uuid() to public.admin_profiles.id.
--   3. Update public.gateway_provision_admin() RPC to explicitly supply
--      gen_random_uuid() on insert, while preserving existing id on duplicate email.
-- ==============================================================================

-- 1. Drop legacy GoTrue auth.users foreign key constraint if it exists
ALTER TABLE public.admin_profiles DROP CONSTRAINT IF EXISTS admin_profiles_id_fkey;

-- 2. Ensure public.admin_profiles.id has DEFAULT gen_random_uuid()
ALTER TABLE public.admin_profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- 3. Replace gateway_provision_admin RPC to explicitly supply gen_random_uuid() on insert
CREATE OR REPLACE FUNCTION public.gateway_provision_admin(
  p_email text,
  p_full_name text,
  p_role text,
  p_password_hash text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  -- Insert or fetch profile in public.admin_profiles
  -- Explicitly supply gen_random_uuid() so id is never null,
  -- and preserve existing id on conflict (duplicate email)
  INSERT INTO public.admin_profiles (id, email, full_name, role, is_active)
  VALUES (gen_random_uuid(), lower(trim(p_email)), trim(p_full_name), 'admin', true)
  ON CONFLICT (email) DO UPDATE
  SET full_name = EXCLUDED.full_name,
      is_active = true,
      updated_at = clock_timestamp()
  RETURNING id INTO v_admin_id;

  -- Insert or update credentials in auth_private.admin_credentials
  INSERT INTO auth_private.admin_credentials (
    admin_id, password_hash, consecutive_failed_logins, is_locked, locked_until, updated_at
  ) VALUES (
    v_admin_id, p_password_hash, 0, false, NULL, clock_timestamp()
  )
  ON CONFLICT (admin_id) DO UPDATE
  SET password_hash = EXCLUDED.password_hash,
      consecutive_failed_logins = 0,
      is_locked = false,
      locked_until = NULL,
      password_changed_at = clock_timestamp(),
      updated_at = clock_timestamp();

  RETURN v_admin_id;
END;
$$;

REVOKE ALL ON FUNCTION public.gateway_provision_admin(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_provision_admin(text, text, text, text) TO service_role;

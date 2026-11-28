-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261127000002_remove_backups_and_maps.sql
-- Description: Permanently removes Backup and Restoration objects and Interactive
--              Map geographic coordinates from venues. Preserves basic venue
--              management (name, address) and the 25-day retention policy.
-- ==============================================================================

-- 1. Remove Backup and Restoration Objects
DROP FUNCTION IF EXISTS public.restore_backup_transactional(jsonb, boolean);
DROP TABLE IF EXISTS public.system_backups CASCADE;

-- 2. Remove Geographic Coordinates from Venues (Preserve id, name, address, timestamps)
ALTER TABLE public.venues DROP COLUMN IF EXISTS latitude;
ALTER TABLE public.venues DROP COLUMN IF EXISTS longitude;

-- 3. Eliminate Obsolete Super Admin Hierarchy (Enforce Equal Administrator Permissions)
ALTER TABLE public.admin_profiles DROP CONSTRAINT IF EXISTS admin_profiles_role_check;
ALTER TABLE public.admin_profiles ADD CONSTRAINT admin_profiles_role_check CHECK (role = 'admin');

-- 4. Add locked_until timestamp for approved 30-minute automatic lockout
ALTER TABLE public.admin_profiles ADD COLUMN IF NOT EXISTS locked_until timestamptz;

-- 5. Update Authentication Functions for 30-Minute Automatic Lockout Policy
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND (is_locked = false OR (locked_until IS NOT NULL AND locked_until <= now()))
  );
$$;

CREATE OR REPLACE FUNCTION public.record_failed_login(p_email text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_attempts integer;
  v_locked boolean;
  v_locked_until timestamptz;
  v_user_id uuid;
BEGIN
  SELECT id, failed_login_attempts, is_locked, locked_until
  INTO v_user_id, v_attempts, v_locked, v_locked_until
  FROM public.admin_profiles
  WHERE lower(email) = lower(trim(p_email))
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_locked THEN
    IF v_locked_until IS NOT NULL AND v_locked_until > now() THEN
      RETURN true;
    ELSE
      v_locked := false;
      v_locked_until := NULL;
      v_attempts := 1;

      UPDATE public.admin_profiles
      SET
        is_locked = false,
        locked_until = NULL,
        failed_login_attempts = 1,
        updated_at = now()
      WHERE id = v_user_id;

      RETURN false;
    END IF;
  END IF;

  v_attempts := v_attempts + 1;

  IF v_attempts >= 15 THEN
    UPDATE public.admin_profiles
    SET
      failed_login_attempts = v_attempts,
      is_locked = true,
      locked_until = now() + INTERVAL '30 minutes',
      updated_at = now()
    WHERE id = v_user_id;

    INSERT INTO public.admin_activity_logs (
      admin_id,
      admin_name,
      action,
      affected_record_type,
      affected_record_id,
      updated_values
    ) VALUES (
      v_user_id,
      'System Security Watcher',
      'ACCOUNT_LOCKED_15_FAILED_ATTEMPTS',
      'admin_profiles',
      v_user_id,
      jsonb_build_object(
        'failed_attempts', v_attempts,
        'locked_at', now(),
        'locked_until', now() + INTERVAL '30 minutes'
      )
    );

    RETURN true;
  ELSE
    UPDATE public.admin_profiles
    SET
      failed_login_attempts = v_attempts,
      updated_at = now()
    WHERE id = v_user_id;

    RETURN false;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.reset_failed_logins(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.admin_profiles
  SET
    failed_login_attempts = 0,
    is_locked = false,
    locked_until = NULL,
    updated_at = now()
  WHERE id = p_user_id
    AND (is_locked = false OR (locked_until IS NOT NULL AND locked_until <= now()));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_unlock_account(p_target_admin_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_caller_name text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only active administrators can unlock accounts.';
  END IF;

  IF v_caller_id = p_target_admin_id THEN
    RAISE EXCEPTION 'Security restriction: An administrator cannot unlock their own account.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.admin_profiles WHERE id = p_target_admin_id) THEN
    RAISE EXCEPTION 'Target administrator account does not exist.';
  END IF;

  SELECT full_name INTO v_caller_name FROM public.admin_profiles WHERE id = v_caller_id;

  UPDATE public.admin_profiles
  SET
    is_locked = false,
    locked_until = NULL,
    failed_login_attempts = 0,
    updated_at = now()
  WHERE id = p_target_admin_id;

  INSERT INTO public.admin_activity_logs (
    admin_id,
    admin_name,
    action,
    affected_record_type,
    affected_record_id,
    updated_values
  ) VALUES (
    v_caller_id,
    v_caller_name,
    'ADMIN_UNLOCK_PEER',
    'admin_profiles',
    p_target_admin_id,
    jsonb_build_object('is_locked', false, 'locked_until', NULL, 'failed_login_attempts', 0, 'unlocked_by', v_caller_id)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_admin_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF current_user <> 'postgres' AND (current_setting('request.jwt.claim.role', true) <> 'service_role') THEN
    IF NEW.is_locked IS DISTINCT FROM OLD.is_locked THEN
      RAISE EXCEPTION 'Security error: is_locked cannot be directly modified. Use admin_unlock_account.';
    END IF;
    IF NEW.locked_until IS DISTINCT FROM OLD.locked_until THEN
      RAISE EXCEPTION 'Security error: locked_until cannot be directly modified.';
    END IF;
    IF NEW.role IS DISTINCT FROM OLD.role THEN
      RAISE EXCEPTION 'Security error: Privilege escalation forbidden. Role cannot be directly modified.';
    END IF;
    IF NEW.failed_login_attempts IS DISTINCT FROM OLD.failed_login_attempts THEN
      RAISE EXCEPTION 'Security error: failed_login_attempts cannot be directly modified.';
    END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active AND NEW.id = auth.uid() THEN
      RAISE EXCEPTION 'Security error: Self-deactivation or self-reactivation is forbidden.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_profile record;
BEGIN
  v_user_id := (event->>'user_id')::uuid;

  SELECT is_active, is_locked, locked_until, failed_login_attempts, role
  INTO v_profile
  FROM public.admin_profiles
  WHERE id = v_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Access denied: Administrator profile not found.',
        'http_code', 403
      )
    );
  END IF;

  IF v_profile.is_locked AND (v_profile.locked_until IS NULL OR v_profile.locked_until > now()) THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Access denied: Account is locked due to 15 consecutive failed password attempts. The account unlocks automatically 30 minutes after lockout, or contact a peer administrator.',
        'http_code', 423
      )
    );
  END IF;

  IF NOT v_profile.is_active THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Access denied: Account is deactivated.',
        'http_code', 403
      )
    );
  END IF;

  IF v_profile.is_locked AND v_profile.locked_until IS NOT NULL AND v_profile.locked_until <= now() THEN
    UPDATE public.admin_profiles
    SET
      is_locked = false,
      locked_until = NULL,
      failed_login_attempts = 0,
      updated_at = now()
    WHERE id = v_user_id;
  END IF;

  RETURN jsonb_set(event, '{claims,user_role}', to_jsonb(COALESCE(v_profile.role, 'admin')));
END;
$$;

-- 6. Ensure 25-Day Retention Routine Permanently Preserves Completed Tournament History
CREATE OR REPLACE FUNCTION public.cleanup_expired_records_25_days()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cutoff timestamptz := now() - INTERVAL '25 days';
  v_deleted_events_count integer := 0;
  v_deleted_logs_count integer := 0;
  v_queued_posters_count integer := 0;
BEGIN
  -- 1. Queue poster images for completed events older than 25 days
  WITH staged_posters AS (
    SELECT poster_storage_path
    FROM public.events
    WHERE status = 'completed'
      AND completed_at < v_cutoff
      AND poster_storage_path IS NOT NULL
  )
  INSERT INTO public.storage_deletion_queue (bucket_id, object_path)
  SELECT 'event-posters', poster_storage_path
  FROM staged_posters;
  GET DIAGNOSTICS v_queued_posters_count = ROW_COUNT;

  -- 2. Delete completed community events older than 25 days (applicable non-permanent records)
  DELETE FROM public.events
  WHERE status = 'completed' AND completed_at < v_cutoff;
  GET DIAGNOSTICS v_deleted_events_count = ROW_COUNT;

  -- NOTE: Completed tournament history (tournaments, teams, matches, games, standings, awards)
  -- is PERMANENT and is strictly excluded from retention deletion.

  -- 3. Delete administrative activity logs older than 25 days
  DELETE FROM public.admin_activity_logs
  WHERE created_at < v_cutoff;
  GET DIAGNOSTICS v_deleted_logs_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'status', 'completed',
    'deleted_events', v_deleted_events_count,
    'deleted_activity_logs', v_deleted_logs_count,
    'queued_posters', v_queued_posters_count,
    'executed_at', now()
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC;

-- 7. Safeguard: Prevent accidental or unauthorized deletion of completed permanent tournaments
CREATE OR REPLACE FUNCTION public.prevent_completed_tournament_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF OLD.status = 'completed' THEN
    RAISE EXCEPTION 'Security error: Completed tournaments are permanent records and cannot be deleted.';
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_completed_tournament_deletion ON public.tournaments;
CREATE TRIGGER trg_prevent_completed_tournament_deletion
  BEFORE DELETE ON public.tournaments
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_completed_tournament_deletion();

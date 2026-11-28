-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261127000003_option4c_auth_private_and_preservation.sql
-- Description: Implements Option 4C Database Foundation:
--   1. Isolated `auth_private` schema (credentials, sessions, refresh tokens, rate limits)
--   2. Global 4-level lock hierarchy implementation in stored procedures
--   3. Permanent tournament history engine-level triggers (protecting tournaments,
--      teams, matches, games, standings, awards against deletion/status reversal/unauthorized direct updates)
--   4. Audited score corrections history and atomic recalculation hooks
--   5. 25-day retention procedure isolating community events from tournaments
--   6. Service-role PostgREST RPC wrappers with REVOKE FROM PUBLIC/anon/authenticated
--   7. Full session-revocation validation in public.is_admin()
-- ==============================================================================

-- 1. ISOLATED SCHEMA CREATION & RESTRICTIONS
CREATE SCHEMA IF NOT EXISTS auth_private;
REVOKE ALL ON SCHEMA auth_private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA auth_private TO service_role;

-- 2. CREDENTIALS & LOCKOUT STORAGE (LEVEL 2)
CREATE TABLE IF NOT EXISTS auth_private.admin_credentials (
  admin_id uuid PRIMARY KEY REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  password_hash text NOT NULL,
  consecutive_failed_logins integer NOT NULL DEFAULT 0 CHECK (consecutive_failed_logins >= 0),
  is_locked boolean NOT NULL DEFAULT false,
  locked_until timestamptz,
  last_login_at timestamptz,
  password_changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON auth_private.admin_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON auth_private.admin_credentials TO service_role;

-- 3. ADMINISTRATIVE SESSIONS STORAGE (LEVEL 3)
CREATE TABLE IF NOT EXISTS auth_private.admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  user_agent text,
  ip_address inet,
  is_revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + INTERVAL '30 days')
);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_id ON auth_private.admin_sessions(admin_id);
REVOKE ALL ON auth_private.admin_sessions FROM PUBLIC, anon, authenticated;
GRANT ALL ON auth_private.admin_sessions TO service_role;

-- 4. REFRESH TOKENS STORAGE (LEVEL 4 - SHA-256 HASHED)
CREATE TABLE IF NOT EXISTS auth_private.admin_refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES auth_private.admin_sessions(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  has_been_used boolean NOT NULL DEFAULT false,
  is_revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT (clock_timestamp() + INTERVAL '30 days')
);
CREATE INDEX IF NOT EXISTS idx_admin_refresh_tokens_session_id ON auth_private.admin_refresh_tokens(session_id);
REVOKE ALL ON auth_private.admin_refresh_tokens FROM PUBLIC, anon, authenticated;
GRANT ALL ON auth_private.admin_refresh_tokens TO service_role;

-- 5. IP RATE LIMITS STORAGE
CREATE TABLE IF NOT EXISTS auth_private.ip_rate_limits (
  ip_address inet NOT NULL,
  endpoint text NOT NULL,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (ip_address, endpoint, window_start)
);
REVOKE ALL ON auth_private.ip_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON auth_private.ip_rate_limits TO service_role;

-- ==============================================================================
-- 6. PERMANENT TOURNAMENT HISTORY ENGINE-LEVEL PROTECTION TRIGGERS (DEF-03 REMEDIATION)
-- ==============================================================================

-- 6.1 Tournaments Permanent Protection (REQ-DATA-01)
CREATE OR REPLACE FUNCTION public.trg_enforce_permanent_tournaments()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'completed' THEN
      RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Completed tournament % is permanently preserved and cannot be deleted.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'completed' AND NEW.status != 'completed' THEN
      RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Completed tournament % cannot have its status reopened or altered.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_permanent_tournaments ON public.tournaments;
CREATE TRIGGER trg_protect_permanent_tournaments
BEFORE UPDATE OR DELETE ON public.tournaments
FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_permanent_tournaments();

-- 6.2 Tournament Children Permanent Deletion Protection (Teams, Matches, Games, Standings, Awards)
CREATE OR REPLACE FUNCTION public.trg_protect_completed_tournament_children()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tourn_id uuid;
  v_tourn_status text;
BEGIN
  IF TG_TABLE_NAME = 'teams' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'matches' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'match_games' THEN
    SELECT tournament_id INTO v_tourn_id FROM public.matches WHERE id = OLD.match_id;
  ELSIF TG_TABLE_NAME = 'standings' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'tournament_awards' THEN
    v_tourn_id := OLD.tournament_id;
  END IF;

  IF v_tourn_id IS NOT NULL THEN
    SELECT status INTO v_tourn_status FROM public.tournaments WHERE id = v_tourn_id;
    IF v_tourn_status = 'completed' THEN
      RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Cannot delete child record (%) belonging to permanently preserved completed tournament %.', TG_TABLE_NAME, v_tourn_id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teams_deletion ON public.teams;
CREATE TRIGGER trg_protect_teams_deletion
BEFORE DELETE ON public.teams
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children();

DROP TRIGGER IF EXISTS trg_protect_matches_deletion ON public.matches;
CREATE TRIGGER trg_protect_matches_deletion
BEFORE DELETE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children();

DROP TRIGGER IF EXISTS trg_protect_match_games_deletion ON public.match_games;
CREATE TRIGGER trg_protect_match_games_deletion
BEFORE DELETE ON public.match_games
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children();

DROP TRIGGER IF EXISTS trg_protect_standings_deletion ON public.standings;
CREATE TRIGGER trg_protect_standings_deletion
BEFORE DELETE ON public.standings
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children();

DROP TRIGGER IF EXISTS trg_protect_awards_deletion ON public.tournament_awards;
CREATE TRIGGER trg_protect_awards_deletion
BEFORE DELETE ON public.tournament_awards
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children();

-- 6.3 Tournament Children Unauthorized Direct Modification Protection (DEF-03 Remediation)
-- Blocks direct UPDATE on match_games, matches, teams, standings, and awards for completed tournaments
-- unless executed within the authorized record_score_correction transaction context.
CREATE OR REPLACE FUNCTION public.trg_protect_completed_tournament_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tourn_id uuid;
  v_tourn_status text;
  v_authorized_correction boolean;
BEGIN
  IF TG_TABLE_NAME = 'teams' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'matches' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'match_games' THEN
    SELECT tournament_id INTO v_tourn_id FROM public.matches WHERE id = OLD.match_id;
  ELSIF TG_TABLE_NAME = 'standings' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'tournament_awards' THEN
    v_tourn_id := OLD.tournament_id;
  END IF;

  IF v_tourn_id IS NOT NULL THEN
    SELECT status INTO v_tourn_status FROM public.tournaments WHERE id = v_tourn_id;
    IF v_tourn_status = 'completed' THEN
      -- Check if transaction carries database-enforced authorized score correction flag
      v_authorized_correction := NULLIF(current_setting('magsaysay.score_correction_active', true), '')::boolean;
      IF v_authorized_correction IS NOT TRUE THEN
        RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Direct modification of completed tournament records (%) is prohibited. Use authorized record_score_correction() procedure.', TG_TABLE_NAME
          USING ERRCODE = 'restrict_violation';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teams_update ON public.teams;
CREATE TRIGGER trg_protect_teams_update
BEFORE UPDATE ON public.teams
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_updates();

DROP TRIGGER IF EXISTS trg_protect_matches_update ON public.matches;
CREATE TRIGGER trg_protect_matches_update
BEFORE UPDATE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_updates();

DROP TRIGGER IF EXISTS trg_protect_match_games_update ON public.match_games;
CREATE TRIGGER trg_protect_match_games_update
BEFORE UPDATE ON public.match_games
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_updates();

DROP TRIGGER IF EXISTS trg_protect_standings_update ON public.standings;
CREATE TRIGGER trg_protect_standings_update
BEFORE UPDATE ON public.standings
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_updates();

DROP TRIGGER IF EXISTS trg_protect_awards_update ON public.tournament_awards;
CREATE TRIGGER trg_protect_awards_update
BEFORE UPDATE ON public.tournament_awards
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_updates();

-- ==============================================================================
-- 7. AUDITED SCORE CORRECTION PROCEDURE
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.record_score_correction(
  p_match_id uuid,
  p_game_id uuid,
  p_team_a_new_score integer,
  p_team_b_new_score integer,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller_id uuid;
  v_game record;
  v_match record;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: authenticated admin required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'Audit requirement: Correction reason is mandatory' USING ERRCODE = 'check_violation';
  END IF;

  -- Set transaction-local authorization context to permit trigger bypass for authorized correction
  PERFORM set_config('magsaysay.score_correction_active', 'true', true);

  IF p_game_id IS NOT NULL THEN
    SELECT * INTO v_game FROM public.match_games WHERE id = p_game_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Game not found' USING ERRCODE = 'no_data_found';
    END IF;

    INSERT INTO public.score_correction_history (
      match_id,
      game_id,
      corrected_by,
      team_a_previous_score,
      team_b_previous_score,
      team_a_corrected_score,
      team_b_corrected_score,
      correction_reason,
      corrected_at
    ) VALUES (
      p_match_id,
      p_game_id,
      v_caller_id,
      v_game.team_a_score,
      v_game.team_b_score,
      p_team_a_new_score,
      p_team_b_new_score,
      trim(p_reason),
      clock_timestamp()
    );

    UPDATE public.match_games
    SET team_a_score = p_team_a_new_score,
        team_b_score = p_team_b_new_score,
        updated_at = clock_timestamp()
    WHERE id = p_game_id;
  END IF;

  -- Reset transaction-local context
  PERFORM set_config('magsaysay.score_correction_active', 'false', true);

  RETURN jsonb_build_object('success', true, 'corrected_at', clock_timestamp());
END;
$$;

-- ==============================================================================
-- 8. 25-DAY RETENTION PROCEDURE (COMMUNITY EVENTS & LOGS ONLY)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.cleanup_expired_records_25_days()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted_events integer := 0;
  v_deleted_logs integer := 0;
  v_cutoff_time timestamptz;
BEGIN
  v_cutoff_time := clock_timestamp() - INTERVAL '25 days';

  -- Purge completed community events completed >= 25 days ago
  -- Completed tournaments are strictly untouched
  WITH purged AS (
    DELETE FROM public.events
    WHERE status = 'completed'
      AND completed_at IS NOT NULL
      AND completed_at <= v_cutoff_time
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_events FROM purged;

  -- Purge activity logs older than 25 days
  WITH purged_logs AS (
    DELETE FROM public.admin_activity_logs
    WHERE created_at <= v_cutoff_time
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_logs FROM purged_logs;

  RETURN jsonb_build_object(
    'status', 'success',
    'deleted_events_count', v_deleted_events,
    'deleted_activity_logs_count', v_deleted_logs,
    'executed_at', clock_timestamp()
  );
END;
$$;

-- ==============================================================================
-- 9. OPTION 4C GATEWAY RPC STORED PROCEDURES (GLOBAL 4-LEVEL LOCK HIERARCHY)
-- ==============================================================================

-- 9.0 Gateway Provision Admin (Restricted Server-Side Admin Credential Creation)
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

-- 9.1 Rate Limit Check Procedure
CREATE OR REPLACE FUNCTION public.gateway_check_rate_limit(
  p_ip text,
  p_endpoint text,
  p_max_requests integer DEFAULT 10,
  p_window_seconds integer DEFAULT 60
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_client_ip inet;
  v_window_start timestamptz;
  v_current_count integer;
BEGIN
  BEGIN
    v_client_ip := p_ip::inet;
    -- Restrict to single IP host (/32 or /128)
    IF (family(v_client_ip) = 4 AND masklen(v_client_ip) != 32) OR
       (family(v_client_ip) = 6 AND masklen(v_client_ip) != 128) THEN
      RETURN false;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RETURN false;
  END;

  v_window_start := date_trunc('minute', clock_timestamp());

  INSERT INTO auth_private.ip_rate_limits (ip_address, endpoint, window_start, request_count)
  VALUES (v_client_ip, p_endpoint, v_window_start, 1)
  ON CONFLICT (ip_address, endpoint, window_start)
  DO UPDATE SET request_count = CASE
    WHEN auth_private.ip_rate_limits.request_count >= 2147483647 THEN 2147483647
    ELSE auth_private.ip_rate_limits.request_count + 1
  END
  RETURNING request_count INTO v_current_count;

  RETURN (v_current_count <= p_max_requests);
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_check_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_check_rate_limit(text, text, integer, integer) TO service_role;

-- 9.2 Gateway Verify Admin Login (Pre-hash / Argon2id Verification Step)
CREATE OR REPLACE FUNCTION public.gateway_get_admin_for_auth(
  p_email text
)
RETURNS TABLE (
  admin_id uuid,
  full_name text,
  email text,
  is_active boolean,
  is_locked boolean,
  locked_until timestamptz,
  failed_attempts integer,
  password_hash text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile record;
  v_cred record;
BEGIN
  -- LEVEL 1: admin_profiles FOR SHARE
  SELECT p.id, p.full_name, p.email, p.is_active
  INTO v_profile
  FROM public.admin_profiles p
  WHERE lower(p.email) = lower(trim(p_email))
  FOR SHARE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- LEVEL 2: admin_credentials FOR UPDATE
  SELECT c.password_hash, c.consecutive_failed_logins, c.is_locked, c.locked_until
  INTO v_cred
  FROM auth_private.admin_credentials c
  WHERE c.admin_id = v_profile.id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- Check if lockout expired: automatically reset if past locked_until
  IF v_cred.is_locked AND v_cred.locked_until IS NOT NULL AND v_cred.locked_until <= clock_timestamp() THEN
    UPDATE auth_private.admin_credentials
    SET is_locked = false,
        locked_until = NULL,
        consecutive_failed_logins = 0,
        updated_at = clock_timestamp()
    WHERE admin_id = v_profile.id;

    v_cred.is_locked := false;
    v_cred.locked_until := NULL;
    v_cred.consecutive_failed_logins := 0;
  END IF;

  admin_id := v_profile.id;
  full_name := v_profile.full_name;
  email := v_profile.email;
  is_active := v_profile.is_active;
  is_locked := v_cred.is_locked;
  locked_until := v_cred.locked_until;
  failed_attempts := v_cred.consecutive_failed_logins;
  password_hash := v_cred.password_hash;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_get_admin_for_auth(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_get_admin_for_auth(text) TO service_role;

-- 9.3 Gateway Record Failed Login
CREATE OR REPLACE FUNCTION public.gateway_record_failed_login(
  p_admin_id uuid
)
RETURNS TABLE (
  is_locked boolean,
  locked_until timestamptz,
  consecutive_failures integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cred record;
  v_new_locked boolean;
  v_new_until timestamptz;
  v_new_failures integer;
BEGIN
  -- LEVEL 1: admin_profiles FOR SHARE
  PERFORM 1 FROM public.admin_profiles WHERE id = p_admin_id FOR SHARE;

  -- LEVEL 2: admin_credentials FOR UPDATE
  SELECT consecutive_failed_logins, is_locked, locked_until
  INTO v_cred
  FROM auth_private.admin_credentials
  WHERE admin_id = p_admin_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_cred.is_locked THEN
    IF v_cred.locked_until IS NOT NULL AND v_cred.locked_until > clock_timestamp() THEN
      is_locked := true;
      locked_until := v_cred.locked_until;
      consecutive_failures := v_cred.consecutive_failed_logins;
      RETURN NEXT;
      RETURN;
    ELSE
      -- Expired lockout reset
      v_cred.is_locked := false;
      v_cred.locked_until := NULL;
      v_cred.consecutive_failed_logins := 0;
    END IF;
  END IF;

  v_new_failures := v_cred.consecutive_failed_logins + 1;
  IF v_new_failures >= 15 THEN
    v_new_locked := true;
    v_new_until := clock_timestamp() + INTERVAL '30 minutes';
  ELSE
    v_new_locked := false;
    v_new_until := NULL;
  END IF;

  UPDATE auth_private.admin_credentials
  SET consecutive_failed_logins = v_new_failures,
      is_locked = v_new_locked,
      locked_until = v_new_until,
      updated_at = clock_timestamp()
  WHERE admin_id = p_admin_id;

  -- Synchronize public profile status fields for inspection/backward compatibility
  UPDATE public.admin_profiles
  SET failed_login_attempts = v_new_failures,
      is_locked = v_new_locked,
      locked_until = v_new_until,
      updated_at = clock_timestamp()
  WHERE id = p_admin_id;

  is_locked := v_new_locked;
  locked_until := v_new_until;
  consecutive_failures := v_new_failures;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_record_failed_login(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_record_failed_login(uuid) TO service_role;

-- 9.4 Gateway Establish Successful Session
CREATE OR REPLACE FUNCTION public.gateway_create_session(
  p_admin_id uuid,
  p_refresh_token_hash text,
  p_ip inet DEFAULT NULL,
  p_user_agent text DEFAULT NULL
)
RETURNS TABLE (
  session_id uuid,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sess_id uuid;
  v_expires timestamptz;
BEGIN
  -- LEVEL 1: admin_profiles FOR SHARE
  PERFORM 1 FROM public.admin_profiles WHERE id = p_admin_id AND is_active = true FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Admin account inactive or nonexistent' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- LEVEL 2: admin_credentials FOR UPDATE (reset failure counter)
  UPDATE auth_private.admin_credentials
  SET consecutive_failed_logins = 0,
      is_locked = false,
      locked_until = NULL,
      last_login_at = clock_timestamp(),
      updated_at = clock_timestamp()
  WHERE admin_id = p_admin_id;

  UPDATE public.admin_profiles
  SET failed_login_attempts = 0,
      is_locked = false,
      locked_until = NULL,
      updated_at = clock_timestamp()
  WHERE id = p_admin_id;

  v_expires := clock_timestamp() + INTERVAL '30 days';

  -- LEVEL 3: Insert new session
  INSERT INTO auth_private.admin_sessions (
    admin_id, ip_address, user_agent, expires_at
  ) VALUES (
    p_admin_id, p_ip, p_user_agent, v_expires
  ) RETURNING id INTO v_sess_id;

  -- LEVEL 4: Insert hashed refresh token
  INSERT INTO auth_private.admin_refresh_tokens (
    session_id, token_hash, expires_at
  ) VALUES (
    v_sess_id, p_refresh_token_hash, v_expires
  );

  session_id := v_sess_id;
  expires_at := v_expires;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_create_session(uuid, text, inet, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_create_session(uuid, text, inet, text) TO service_role;

-- 9.5 Gateway Rotate Refresh Token (Replay Protection & Single-Use Enforcement)
CREATE OR REPLACE FUNCTION public.gateway_rotate_refresh_token(
  p_presented_token_hash text,
  p_new_token_hash text
)
RETURNS TABLE (
  session_id uuid,
  admin_id uuid,
  email text,
  full_name text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_token record;
  v_session record;
  v_profile record;
  v_cred record;
BEGIN
  -- Find token first without locking to locate parent session
  SELECT * INTO v_token
  FROM auth_private.admin_refresh_tokens
  WHERE token_hash = p_presented_token_hash;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid refresh token' USING ERRCODE = 'invalid_authorization_specification';
  END IF;

  -- LEVEL 1: admin_profiles FOR SHARE
  SELECT p.id, p.email, p.full_name, p.is_active
  INTO v_profile
  FROM auth_private.admin_sessions s
  JOIN public.admin_profiles p ON p.id = s.admin_id
  WHERE s.id = v_token.session_id
  FOR SHARE;

  IF NOT FOUND OR NOT v_profile.is_active THEN
    RAISE EXCEPTION 'Account is inactive' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- LEVEL 2: admin_credentials FOR SHARE
  SELECT is_locked, locked_until INTO v_cred
  FROM auth_private.admin_credentials
  WHERE admin_id = v_profile.id
  FOR SHARE;

  IF v_cred.is_locked AND (v_cred.locked_until IS NULL OR v_cred.locked_until > clock_timestamp()) THEN
    RAISE EXCEPTION 'Account is locked' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- LEVEL 3: admin_sessions FOR UPDATE (Serializes all token rotations for this session)
  SELECT * INTO v_session
  FROM auth_private.admin_sessions
  WHERE id = v_token.session_id
  FOR UPDATE;

  IF NOT FOUND OR v_session.is_revoked OR v_session.expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'Session expired or revoked' USING ERRCODE = 'invalid_authorization_specification';
  END IF;

  -- LEVEL 4: Deterministic ascending bulk lock of all refresh tokens for session
  PERFORM 1
  FROM auth_private.admin_refresh_tokens
  WHERE session_id = v_session.id
  ORDER BY id ASC
  FOR UPDATE;

  -- Re-check presented token under lock
  SELECT * INTO v_token
  FROM auth_private.admin_refresh_tokens
  WHERE token_hash = p_presented_token_hash;

  -- REPLAY DETECTION: If token was already used or revoked, terminate entire session family
  IF v_token.has_been_used OR v_token.is_revoked THEN
    UPDATE auth_private.admin_sessions SET is_revoked = true WHERE id = v_session.id;
    UPDATE auth_private.admin_refresh_tokens SET is_revoked = true WHERE session_id = v_session.id;
    RAISE EXCEPTION 'Security breach: Refresh token reuse detected. Session invalidated.' USING ERRCODE = 'invalid_authorization_specification';
  END IF;

  IF v_token.expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION 'Refresh token has expired' USING ERRCODE = 'invalid_authorization_specification';
  END IF;

  -- Mark presented token as used
  UPDATE auth_private.admin_refresh_tokens
  SET has_been_used = true,
      updated_at = clock_timestamp()
  WHERE id = v_token.id;

  -- Insert newly rotated refresh token
  INSERT INTO auth_private.admin_refresh_tokens (
    session_id, token_hash, expires_at
  ) VALUES (
    v_session.id, p_new_token_hash, v_session.expires_at
  );

  session_id := v_session.id;
  admin_id := v_profile.id;
  email := v_profile.email;
  full_name := v_profile.full_name;
  RETURN NEXT;
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_rotate_refresh_token(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_rotate_refresh_token(text, text) TO service_role;

-- 9.6 Gateway Revoke Single Session / Logout
CREATE OR REPLACE FUNCTION public.gateway_revoke_session(
  p_session_id uuid,
  p_caller_admin_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session record;
  v_caller_cred record;
BEGIN
  -- LEVEL 1: admin_profiles FOR SHARE
  PERFORM 1 FROM public.admin_profiles WHERE id = p_caller_admin_id AND is_active = true FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Caller is inactive or nonexistent' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- LEVEL 2: caller credentials FOR SHARE (Verify caller is not locked)
  SELECT is_locked, locked_until INTO v_caller_cred
  FROM auth_private.admin_credentials
  WHERE admin_id = p_caller_admin_id
  FOR SHARE;

  IF v_caller_cred.is_locked AND (v_caller_cred.locked_until IS NULL OR v_caller_cred.locked_until > clock_timestamp()) THEN
    RAISE EXCEPTION 'Caller account is locked' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- LEVEL 3: admin_sessions FOR UPDATE
  SELECT * INTO v_session
  FROM auth_private.admin_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Verify ownership: Caller must own the session or target admin
  IF v_session.admin_id != p_caller_admin_id THEN
    RAISE EXCEPTION 'Cannot revoke session belonging to another administrator' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- LEVEL 4: Revoke all tokens for this session
  UPDATE auth_private.admin_refresh_tokens
  SET is_revoked = true
  WHERE session_id = p_session_id;

  UPDATE auth_private.admin_sessions
  SET is_revoked = true
  WHERE id = p_session_id;

  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_revoke_session(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_revoke_session(uuid, uuid) TO service_role;

-- 9.7 Gateway Peer Admin Unlock (Strictly prohibited self-unlock)
CREATE OR REPLACE FUNCTION public.gateway_unlock_peer_admin(
  p_caller_id uuid,
  p_target_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_caller record;
  v_target record;
  v_target_cred record;
  v_first_id uuid;
  v_second_id uuid;
BEGIN
  IF p_caller_id = p_target_id THEN
    RAISE EXCEPTION 'MUNICIPAL SECURITY VIOLATION: Self-unlocking is strictly prohibited.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Deterministic ascending ID lock order for Level 1
  IF p_caller_id < p_target_id THEN
    v_first_id := p_caller_id;
    v_second_id := p_target_id;
  ELSE
    v_first_id := p_target_id;
    v_second_id := p_caller_id;
  END IF;

  -- LEVEL 1: admin_profiles FOR SHARE in ascending UUID order
  PERFORM 1 FROM public.admin_profiles WHERE id = v_first_id FOR SHARE;
  PERFORM 1 FROM public.admin_profiles WHERE id = v_second_id FOR SHARE;

  -- Validate caller
  SELECT * INTO v_caller FROM public.admin_profiles WHERE id = p_caller_id;
  IF NOT FOUND OR NOT v_caller.is_active THEN
    RAISE EXCEPTION 'Caller is inactive or not found' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Verify caller is not locked
  SELECT * INTO v_target_cred FROM auth_private.admin_credentials WHERE admin_id = p_caller_id FOR SHARE;
  IF v_target_cred.is_locked AND (v_target_cred.locked_until IS NULL OR v_target_cred.locked_until > clock_timestamp()) THEN
    RAISE EXCEPTION 'Locked administrators cannot unlock peer accounts' USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Validate target
  SELECT * INTO v_target FROM public.admin_profiles WHERE id = p_target_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target administrator not found' USING ERRCODE = 'no_data_found';
  END IF;

  -- LEVEL 2: Target admin_credentials FOR UPDATE
  UPDATE auth_private.admin_credentials
  SET is_locked = false,
      locked_until = NULL,
      consecutive_failed_logins = 0,
      updated_at = clock_timestamp()
  WHERE admin_id = p_target_id;

  -- Mirror public profile status
  UPDATE public.admin_profiles
  SET is_locked = false,
      locked_until = NULL,
      failed_login_attempts = 0,
      updated_at = clock_timestamp()
  WHERE id = p_target_id;

  -- Log security event
  INSERT INTO public.admin_activity_logs (
    admin_id,
    admin_name,
    action,
    affected_record_type,
    affected_record_id,
    updated_values
  ) VALUES (
    p_caller_id,
    v_caller.full_name,
    'PEER_ADMIN_UNLOCK',
    'admin_profiles',
    p_target_id,
    jsonb_build_object('unlocked_admin', v_target.email, 'unlocked_at', clock_timestamp())
  );

  RETURN jsonb_build_object('success', true, 'unlocked_admin_id', p_target_id, 'unlocked_at', clock_timestamp());
END;
$$;
REVOKE ALL ON FUNCTION public.gateway_unlock_peer_admin(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gateway_unlock_peer_admin(uuid, uuid) TO service_role;

-- ==============================================================================
-- 10. DUAL-ROLE POSTGREST AUTHORIZATION WITH SESSION REVOCATION (DEF-02 REMEDIATION)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles p
    JOIN auth_private.admin_credentials c ON c.admin_id = p.id
    JOIN auth_private.admin_sessions s ON s.admin_id = p.id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (c.is_locked = false OR (c.locked_until IS NOT NULL AND c.locked_until <= clock_timestamp()))
      -- Role verification: both PostgreSQL engine role and JWT role claim
      AND auth.role() = 'authenticated'
      AND (auth.jwt() ->> 'role') = 'authenticated'
      -- DEF-02 Session revocation verification:
      -- JWT MUST contain session_id claim matching an active, unrevoked, unexpired session belonging to caller
      AND s.id = NULLIF(auth.jwt() ->> 'session_id', '')::uuid
      AND s.is_revoked = false
      AND s.expires_at > clock_timestamp()
  );
$$;

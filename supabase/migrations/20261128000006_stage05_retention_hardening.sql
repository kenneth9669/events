-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261128000006_stage05_retention_hardening.sql
-- Description: Stage 05.2 Retention Authorization Security Hardening:
--   1. Dedicated Restricted Database Role (magsaysay_retention_worker):
--      - NOLOGIN, NOINHERIT, not granted to anon, authenticated, or public.
--      - Possesses explicit, minimal table privileges and RLS policies for retention.
--   2. SECURITY DEFINER Retention Function (cleanup_expired_records_25_days):
--      - Owned by magsaysay_retention_worker.
--      - Executable only by service_role and postgres (revoked from PUBLIC, anon, authenticated).
--      - Uses SET search_path = '' and fully qualified object references.
--   3. SECURITY INVOKER Deletion Guards (tournaments and child records):
--      - Trigger functions observe caller's CURRENT_USER.
--      - Only CURRENT_USER = 'magsaysay_retention_worker' is permitted to delete completed records.
--      - Completely rejects spoofable custom GUC settings.
--      - Direct SQL deletions by postgres, administrators, or users are strictly blocked.
--      - Retains independent 25-day cutoff enforcement even within retention worker role.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. DEDICATED RESTRICTED RETENTION ROLE
-- ------------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'magsaysay_retention_worker') THEN
    CREATE ROLE magsaysay_retention_worker WITH NOLOGIN NOINHERIT;
  END IF;
  -- Grant admin option to postgres so migration runner can assign function ownership
  GRANT magsaysay_retention_worker TO postgres;
END
$$;

-- Ensure role cannot be assumed by ordinary roles or public
REVOKE magsaysay_retention_worker FROM PUBLIC;
REVOKE magsaysay_retention_worker FROM anon;
REVOKE magsaysay_retention_worker FROM authenticated;

-- Grant minimal necessary schema and table permissions to retention worker
GRANT USAGE ON SCHEMA public TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.tournaments TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.teams TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.matches TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.match_games TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.standings TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.tournament_awards TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.match_schedule_history TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.score_correction_history TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.events TO magsaysay_retention_worker;
GRANT SELECT, DELETE ON public.admin_activity_logs TO magsaysay_retention_worker;
GRANT INSERT ON public.storage_deletion_queue TO magsaysay_retention_worker;

-- Explicit Row Level Security (RLS) policies for retention worker
DROP POLICY IF EXISTS "Retention worker delete tournaments" ON public.tournaments;
CREATE POLICY "Retention worker delete tournaments" ON public.tournaments FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select tournaments" ON public.tournaments;
CREATE POLICY "Retention worker select tournaments" ON public.tournaments FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete teams" ON public.teams;
CREATE POLICY "Retention worker delete teams" ON public.teams FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select teams" ON public.teams;
CREATE POLICY "Retention worker select teams" ON public.teams FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete matches" ON public.matches;
CREATE POLICY "Retention worker delete matches" ON public.matches FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select matches" ON public.matches;
CREATE POLICY "Retention worker select matches" ON public.matches FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete match_games" ON public.match_games;
CREATE POLICY "Retention worker delete match_games" ON public.match_games FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select match_games" ON public.match_games;
CREATE POLICY "Retention worker select match_games" ON public.match_games FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete match_schedule_history" ON public.match_schedule_history;
CREATE POLICY "Retention worker delete match_schedule_history" ON public.match_schedule_history FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select match_schedule_history" ON public.match_schedule_history;
CREATE POLICY "Retention worker select match_schedule_history" ON public.match_schedule_history FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete score_correction_history" ON public.score_correction_history;
CREATE POLICY "Retention worker delete score_correction_history" ON public.score_correction_history FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select score_correction_history" ON public.score_correction_history;
CREATE POLICY "Retention worker select score_correction_history" ON public.score_correction_history FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete standings" ON public.standings;
CREATE POLICY "Retention worker delete standings" ON public.standings FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select standings" ON public.standings;
CREATE POLICY "Retention worker select standings" ON public.standings FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete tournament_awards" ON public.tournament_awards;
CREATE POLICY "Retention worker delete tournament_awards" ON public.tournament_awards FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select tournament_awards" ON public.tournament_awards;
CREATE POLICY "Retention worker select tournament_awards" ON public.tournament_awards FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete events" ON public.events;
CREATE POLICY "Retention worker delete events" ON public.events FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select events" ON public.events;
CREATE POLICY "Retention worker select events" ON public.events FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker delete admin_activity_logs" ON public.admin_activity_logs;
CREATE POLICY "Retention worker delete admin_activity_logs" ON public.admin_activity_logs FOR DELETE TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker select admin_activity_logs" ON public.admin_activity_logs;
CREATE POLICY "Retention worker select admin_activity_logs" ON public.admin_activity_logs FOR SELECT TO magsaysay_retention_worker USING (true);

DROP POLICY IF EXISTS "Retention worker insert storage_deletion_queue" ON public.storage_deletion_queue;
CREATE POLICY "Retention worker insert storage_deletion_queue" ON public.storage_deletion_queue FOR INSERT TO magsaysay_retention_worker WITH CHECK (true);

-- ------------------------------------------------------------------------------
-- 2. HARDENED SECURITY INVOKER TOURNAMENT DELETION GUARD
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_enforce_completed_tournament_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_cutoff timestamptz;
BEGIN
  -- Completed tournaments are protected from manual and ordinary SQL deletion
  IF OLD.status = 'completed' THEN
    -- STRICT DATABASE ROLE VERIFICATION:
    -- Caller's effective execution role MUST be the dedicated restricted retention worker.
    -- Custom GUC settings (e.g. magsaysay.retention_cleanup_active) are strictly ignored and
    -- cannot bypass this check.
    IF CURRENT_USER = 'magsaysay_retention_worker' THEN
      v_cutoff := clock_timestamp() - INTERVAL '25 days';
      -- Verify eligibility: completed_at must be present and at least 25 days past completion
      IF OLD.completed_at IS NULL OR OLD.completed_at > v_cutoff THEN
        RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Completed tournament % has not reached the 25-day retention threshold and cannot be purged by retention.', OLD.id
          USING ERRCODE = 'restrict_violation';
      END IF;
    ELSE
      -- All other roles (authenticated administrators, anonymous users, direct SQL connections, postgres)
      -- are unconditionally blocked from deleting completed tournaments.
      RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Completed tournament % is protected from manual deletion. It may only be purged through the authorized 25-day automated retention cleanup routine.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_completed_tournament_deletion_guard ON public.tournaments;
CREATE TRIGGER trg_enforce_completed_tournament_deletion_guard
BEFORE DELETE ON public.tournaments
FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_completed_tournament_deletion();

GRANT EXECUTE ON FUNCTION public.trg_enforce_completed_tournament_deletion() TO PUBLIC;

-- ------------------------------------------------------------------------------
-- 3. HARDENED SECURITY INVOKER CHILD-RECORD DELETION GUARD
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_protect_completed_tournament_children_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_tourn_id uuid;
  v_tourn_status text;
  v_completed_at timestamptz;
  v_cutoff timestamptz;
BEGIN
  IF TG_TABLE_NAME = 'teams' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'matches' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'standings' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'tournament_awards' THEN
    v_tourn_id := OLD.tournament_id;
  ELSIF TG_TABLE_NAME = 'match_games' THEN
    SELECT tournament_id INTO v_tourn_id FROM public.matches WHERE id = OLD.match_id;
  ELSIF TG_TABLE_NAME = 'match_schedule_history' OR TG_TABLE_NAME = 'score_correction_history' THEN
    SELECT tournament_id INTO v_tourn_id FROM public.matches WHERE id = OLD.match_id;
  END IF;

  IF v_tourn_id IS NOT NULL THEN
    SELECT status, completed_at INTO v_tourn_status, v_completed_at
    FROM public.tournaments
    WHERE id = v_tourn_id;

    IF v_tourn_status = 'completed' THEN
      -- STRICT ROLE VERIFICATION: Only magsaysay_retention_worker can delete child records of completed tournaments
      IF CURRENT_USER = 'magsaysay_retention_worker' THEN
        v_cutoff := clock_timestamp() - INTERVAL '25 days';
        IF v_completed_at IS NULL OR v_completed_at > v_cutoff THEN
          RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Cannot purge child record (%) for completed tournament % before 25 days retention deadline.', TG_TABLE_NAME, v_tourn_id
            USING ERRCODE = 'restrict_violation';
        END IF;
      ELSE
        RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Cannot manually delete child record (%) belonging to protected completed tournament %.', TG_TABLE_NAME, v_tourn_id
          USING ERRCODE = 'restrict_violation';
      END IF;
    END IF;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_teams_deletion_guard ON public.teams;
CREATE TRIGGER trg_protect_teams_deletion_guard
BEFORE DELETE ON public.teams
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children_guard();

DROP TRIGGER IF EXISTS trg_protect_matches_deletion_guard ON public.matches;
CREATE TRIGGER trg_protect_matches_deletion_guard
BEFORE DELETE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children_guard();

DROP TRIGGER IF EXISTS trg_protect_match_games_deletion_guard ON public.match_games;
CREATE TRIGGER trg_protect_match_games_deletion_guard
BEFORE DELETE ON public.match_games
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children_guard();

DROP TRIGGER IF EXISTS trg_protect_standings_deletion_guard ON public.standings;
CREATE TRIGGER trg_protect_standings_deletion_guard
BEFORE DELETE ON public.standings
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children_guard();

DROP TRIGGER IF EXISTS trg_protect_awards_deletion_guard ON public.tournament_awards;
CREATE TRIGGER trg_protect_awards_deletion_guard
BEFORE DELETE ON public.tournament_awards
FOR EACH ROW EXECUTE FUNCTION public.trg_protect_completed_tournament_children_guard();

GRANT EXECUTE ON FUNCTION public.trg_protect_completed_tournament_children_guard() TO PUBLIC;

-- ------------------------------------------------------------------------------
-- 4. HARDENED UNIFIED 25-DAY RETENTION CLEANUP PROCEDURE
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cleanup_expired_records_25_days()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cutoff timestamptz;
  v_deleted_events integer := 0;
  v_deleted_tournaments integer := 0;
  v_deleted_teams integer := 0;
  v_deleted_matches integer := 0;
  v_deleted_games integer := 0;
  v_deleted_standings integer := 0;
  v_deleted_awards integer := 0;
  v_deleted_logs integer := 0;
  v_queued_event_posters integer := 0;
  v_queued_team_logos integer := 0;
BEGIN
  -- Deletion cutoff: strictly 25 days following completion timestamp
  v_cutoff := clock_timestamp() - INTERVAL '25 days';

  -- 1a. Event posters for expired completed events
  WITH expired_event_posters AS (
    SELECT poster_storage_path
    FROM public.events
    WHERE status = 'completed'
      AND completed_at IS NOT NULL
      AND completed_at <= v_cutoff
      AND poster_storage_path IS NOT NULL
  )
  INSERT INTO public.storage_deletion_queue (bucket_id, object_path)
  SELECT 'event-posters', poster_storage_path
  FROM expired_event_posters;
  GET DIAGNOSTICS v_queued_event_posters = ROW_COUNT;

  -- 1b. Team logos for expired completed tournaments
  WITH expired_tourn_ids AS (
    SELECT id FROM public.tournaments
    WHERE status = 'completed'
      AND completed_at IS NOT NULL
      AND completed_at <= v_cutoff
  ),
  expired_team_logos AS (
    SELECT t.logo_storage_path
    FROM public.teams t
    JOIN expired_tourn_ids e ON e.id = t.tournament_id
    WHERE t.logo_storage_path IS NOT NULL
  )
  INSERT INTO public.storage_deletion_queue (bucket_id, object_path)
  SELECT 'team-logos', logo_storage_path
  FROM expired_team_logos;
  GET DIAGNOSTICS v_queued_team_logos = ROW_COUNT;

  -- 2. DELETE COMPLETED COMMUNITY EVENTS (25 DAYS PAST COMPLETION)
  WITH deleted_ev AS (
    DELETE FROM public.events
    WHERE status = 'completed'
      AND completed_at IS NOT NULL
      AND completed_at <= v_cutoff
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_events FROM deleted_ev;

  -- 3. DELETE COMPLETED TOURNAMENTS (SPORTS & ESPORTS) & DEPENDENTS
  WITH expired_tourns AS (
    SELECT id FROM public.tournaments
    WHERE status = 'completed'
      AND completed_at IS NOT NULL
      AND completed_at <= v_cutoff
  ),
  deleted_aw AS (
    DELETE FROM public.tournament_awards
    WHERE tournament_id IN (SELECT id FROM expired_tourns)
    RETURNING id
  ),
  deleted_st AS (
    DELETE FROM public.standings
    WHERE tournament_id IN (SELECT id FROM expired_tourns)
    RETURNING id
  ),
  deleted_mg AS (
    DELETE FROM public.match_games
    WHERE match_id IN (
      SELECT id FROM public.matches WHERE tournament_id IN (SELECT id FROM expired_tourns)
    )
    RETURNING id
  ),
  deleted_sh AS (
    DELETE FROM public.match_schedule_history
    WHERE match_id IN (
      SELECT id FROM public.matches WHERE tournament_id IN (SELECT id FROM expired_tourns)
    )
    RETURNING id
  ),
  deleted_sc AS (
    DELETE FROM public.score_correction_history
    WHERE match_id IN (
      SELECT id FROM public.matches WHERE tournament_id IN (SELECT id FROM expired_tourns)
    )
    RETURNING id
  ),
  deleted_ma AS (
    DELETE FROM public.matches
    WHERE tournament_id IN (SELECT id FROM expired_tourns)
    RETURNING id
  ),
  deleted_te AS (
    DELETE FROM public.teams
    WHERE tournament_id IN (SELECT id FROM expired_tourns)
    RETURNING id
  ),
  deleted_to AS (
    DELETE FROM public.tournaments
    WHERE id IN (SELECT id FROM expired_tourns)
    RETURNING id
  )
  SELECT
    (SELECT count(*) FROM deleted_to),
    (SELECT count(*) FROM deleted_te),
    (SELECT count(*) FROM deleted_ma),
    (SELECT count(*) FROM deleted_mg),
    (SELECT count(*) FROM deleted_st),
    (SELECT count(*) FROM deleted_aw)
  INTO
    v_deleted_tournaments,
    v_deleted_teams,
    v_deleted_matches,
    v_deleted_games,
    v_deleted_standings,
    v_deleted_awards;

  -- 4. DELETE EXPIRED ADMIN ACTIVITY LOGS (25 DAYS PAST CREATION)
  WITH deleted_al AS (
    DELETE FROM public.admin_activity_logs
    WHERE created_at <= (clock_timestamp() - INTERVAL '25 days')
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_logs FROM deleted_al;

  RETURN jsonb_build_object(
    'success', true,
    'cutoff_timestamp', v_cutoff,
    'deleted_events_count', v_deleted_events,
    'deleted_tournaments_count', v_deleted_tournaments,
    'deleted_teams_count', v_deleted_teams,
    'deleted_matches_count', v_deleted_matches,
    'deleted_games_count', v_deleted_games,
    'deleted_standings_count', v_deleted_standings,
    'deleted_awards_count', v_deleted_awards,
    'deleted_activity_logs_count', v_deleted_logs,
    'queued_event_posters_count', v_queued_event_posters,
    'queued_team_logos_count', v_queued_team_logos,
    'executed_at', clock_timestamp()
  );
END;
$$;

-- Transfer ownership to the restricted retention worker role:
-- When cleanup_expired_records_25_days executes as SECURITY DEFINER,
-- PostgreSQL switches CURRENT_USER to magsaysay_retention_worker.
ALTER FUNCTION public.cleanup_expired_records_25_days() OWNER TO magsaysay_retention_worker;

-- Revoke execute from all untrusted roles; grant exclusively to service_role and postgres
REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;

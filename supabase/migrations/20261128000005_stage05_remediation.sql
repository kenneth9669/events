-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261128000005_stage05_remediation.sql
-- Description: Stage 05.1 Targeted Remediation:
--   1. Database-Level Completed Tournament Deletion Protection:
--      - Enforces strict BEFORE DELETE trigger on public.tournaments and child records.
--      - Blocks ordinary manual/SQL deletion of completed tournaments.
--      - Distinguishes legitimate automated 25-day retention cleanup using a secure,
--        transaction-scoped authorization setting accessible only to service_role.
--      - Prevents premature retention purge of ineligible completed tournaments (< 25 days).
--   2. Multi-Space Team Name Normalization Index:
--      - Updates idx_teams_duplicate_check to normalize consecutive internal whitespace.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. DATABASE-LEVEL COMPLETED TOURNAMENT DELETION GUARD
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_enforce_completed_tournament_deletion()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_retention_auth text;
  v_cutoff timestamptz;
BEGIN
  -- Only completed tournaments are protected from manual deletion
  IF OLD.status = 'completed' THEN
    BEGIN
      v_retention_auth := current_setting('magsaysay.retention_cleanup_active', true);
    EXCEPTION WHEN OTHERS THEN
      v_retention_auth := NULL;
    END;

    -- Check if execution is within the authorized automated retention routine
    IF v_retention_auth = 'authorized_retention_service_role' THEN
      v_cutoff := clock_timestamp() - INTERVAL '25 days';
      -- Verify eligibility: completed_at must be present and <= 25 days past completion
      IF OLD.completed_at IS NULL OR OLD.completed_at > v_cutoff THEN
        RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Completed tournament % has not reached the 25-day retention threshold and cannot be purged by retention.', OLD.id
          USING ERRCODE = 'restrict_violation';
      END IF;
    ELSE
      -- Ordinary manual deletion attempt is strictly blocked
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

-- ------------------------------------------------------------------------------
-- 2. PROTECT COMPLETED TOURNAMENT CHILD RECORDS FROM MANUAL DELETION
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.trg_protect_completed_tournament_children_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tourn_id uuid;
  v_tourn_status text;
  v_completed_at timestamptz;
  v_retention_auth text;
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
      BEGIN
        v_retention_auth := current_setting('magsaysay.retention_cleanup_active', true);
      EXCEPTION WHEN OTHERS THEN
        v_retention_auth := NULL;
      END IF;

      IF v_retention_auth = 'authorized_retention_service_role' THEN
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

-- ------------------------------------------------------------------------------
-- 3. UPDATED UNIFIED 25-DAY RETENTION CLEANUP PROCEDURE WITH SECURE CONTEXT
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
  -- Activate transaction-scoped authorization for legitimate retention execution
  PERFORM set_config('magsaysay.retention_cleanup_active', 'authorized_retention_service_role', true);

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

  -- Reset transaction configuration setting before exit
  PERFORM set_config('magsaysay.retention_cleanup_active', 'inactive', true);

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

-- Restrict execution to service_role only (never callable by ordinary clients)
REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;

-- ------------------------------------------------------------------------------
-- 4. TEAM NAME NORMALIZATION INDEX (INTERNAL CONSECUTIVE WHITESPACE COLLAPSE)
-- ------------------------------------------------------------------------------

DROP INDEX IF EXISTS public.idx_teams_duplicate_check;
CREATE INDEX idx_teams_duplicate_check ON public.teams (
  tournament_id,
  lower(regexp_replace(trim(name), '\s+', ' ', 'g'))
);

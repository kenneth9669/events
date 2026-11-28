-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261128000004_retention_policy_correction_25_days.sql
-- Description: Corrects retention policy across the system:
--   1. Permanently removes triggers that blocked deletion of completed tournaments
--      and their child records (teams, matches, games, standings, awards).
--   2. Modifies update protection so that completed tournaments cannot be mutated
--      directly while active, but permits clean automated 25-day deletion.
--   3. Implements unified 25-day deletion procedure for:
--      - Completed Community Events (completed_at <= now() - interval '25 days')
--      - Completed Sports Tournaments (completed_at <= now() - interval '25 days')
--      - Completed Esports Tournaments (completed_at <= now() - interval '25 days')
--      - Dependent records (teams, matches, games, standings, awards, posters, logos)
--      - Activity logs (created_at <= now() - interval '25 days')
--   4. Preserves active, scheduled, ongoing tournaments/events from deletion.
--   5. Eliminates any permanent archive, soft-delete archive, or indefinite storage.
-- ==============================================================================

-- 1. DROP OBSOLETE PERMANENT TOURNAMENT DELETION TRIGGERS
DROP TRIGGER IF EXISTS trg_prevent_completed_tournament_deletion ON public.tournaments;
DROP FUNCTION IF EXISTS public.prevent_completed_tournament_deletion();

DROP TRIGGER IF EXISTS trg_protect_permanent_tournaments ON public.tournaments;
DROP TRIGGER IF EXISTS trg_protect_teams_deletion ON public.teams;
DROP TRIGGER IF EXISTS trg_protect_matches_deletion ON public.matches;
DROP TRIGGER IF EXISTS trg_protect_match_games_deletion ON public.match_games;
DROP TRIGGER IF EXISTS trg_protect_standings_deletion ON public.standings;
DROP TRIGGER IF EXISTS trg_protect_awards_deletion ON public.tournament_awards;
DROP FUNCTION IF EXISTS public.trg_protect_completed_tournament_children();

-- 2. REVISE UPDATE PROTECTION TO ALLOW DELETION WHILE GUARDING ACTIVE MUTATIONS
CREATE OR REPLACE FUNCTION public.trg_enforce_completed_tournament_lifecycle()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Prevent reopening a completed tournament to an earlier status
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'completed' AND NEW.status != 'completed' THEN
      RAISE EXCEPTION 'MUNICIPAL INTEGRITY VIOLATION: Completed tournament % cannot have its status reopened.', OLD.id
        USING ERRCODE = 'restrict_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_completed_tournament_lifecycle ON public.tournaments;
CREATE TRIGGER trg_enforce_completed_tournament_lifecycle
BEFORE UPDATE ON public.tournaments
FOR EACH ROW EXECUTE FUNCTION public.trg_enforce_completed_tournament_lifecycle();

-- 3. UNIFIED 25-DAY RETENTION CLEANUP PROCEDURE (EVENTS, TOURNAMENTS & DEPENDENTS)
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

  -- --------------------------------------------------------------------------
  -- STEP 1: QUEUE ASSETS FOR STORAGE CLEANUP
  -- --------------------------------------------------------------------------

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

  -- --------------------------------------------------------------------------
  -- STEP 2: DELETE COMPLETED COMMUNITY EVENTS (25 DAYS PAST COMPLETION)
  -- --------------------------------------------------------------------------
  WITH deleted_ev AS (
    DELETE FROM public.events
    WHERE status = 'completed'
      AND completed_at IS NOT NULL
      AND completed_at <= v_cutoff
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_events FROM deleted_ev;

  -- --------------------------------------------------------------------------
  -- STEP 3: DELETE COMPLETED TOURNAMENTS (SPORTS & ESPORTS) & DEPENDENTS
  -- --------------------------------------------------------------------------
  -- Tournaments cascade to teams, matches, standings, awards, games, and history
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

  -- --------------------------------------------------------------------------
  -- STEP 4: DELETE EXPIRED ADMIN ACTIVITY LOGS (25 DAYS PAST CREATION)
  -- --------------------------------------------------------------------------
  WITH deleted_logs AS (
    DELETE FROM public.admin_activity_logs
    WHERE created_at <= v_cutoff
    RETURNING id
  )
  SELECT count(*) INTO v_deleted_logs FROM deleted_logs;

  RETURN jsonb_build_object(
    'status', 'success',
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

-- Restrict execution to service_role and superuser only
REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;

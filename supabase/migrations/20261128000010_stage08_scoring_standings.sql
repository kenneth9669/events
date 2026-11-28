-- =============================================================================
-- Migration: 20261128000010_stage08_scoring_standings.sql
-- Stage 08: Match Results, Scorekeeping, Audit History & Standings Engine
-- =============================================================================

-- 1. Extend public.matches to support draw outcomes (e.g. Football league matches)
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS is_draw boolean NOT NULL DEFAULT false;

-- 2. Extend public.standings to support draws
ALTER TABLE public.standings
  ADD COLUMN IF NOT EXISTS draws integer NOT NULL DEFAULT 0 CHECK (draws >= 0);

-- 3. Extend and harden public.score_correction_history
-- 3.1 Relax corrected_by to allow NULL for background tasks, tests, or service roles
ALTER TABLE public.score_correction_history
  ALTER COLUMN corrected_by DROP NOT NULL;

-- 3.2 Update constraint on game_number to allow 0 for match-level corrections
ALTER TABLE public.score_correction_history
  DROP CONSTRAINT IF EXISTS score_correction_history_game_number_check;

ALTER TABLE public.score_correction_history
  ADD CONSTRAINT score_correction_history_game_number_check CHECK (game_number >= 0);

-- 3.3 Add match-level tracking and metadata columns
ALTER TABLE public.score_correction_history
  ADD COLUMN IF NOT EXISTS correction_type text NOT NULL DEFAULT 'game_score',
  ADD COLUMN IF NOT EXISTS previous_winner_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_winner_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS previous_team_a_wins integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS previous_team_b_wins integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_team_a_wins integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS updated_team_b_wins integer DEFAULT 0;

-- 4. Database-Enforced Immutability for Score Correction History
-- Prevents any modification (UPDATE) or deletion (DELETE) of audit trail records
CREATE OR REPLACE FUNCTION public.prevent_score_correction_history_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RAISE EXCEPTION 'score_correction_history records are strictly immutable and cannot be updated or deleted';
END;
$$;

DROP TRIGGER IF EXISTS trg_immutable_score_correction_history ON public.score_correction_history;
CREATE TRIGGER trg_immutable_score_correction_history
  BEFORE UPDATE OR DELETE ON public.score_correction_history
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_score_correction_history_tampering();

-- 5. Stored Procedure: Recalculate Tournament Standings
-- Computes points, wins, losses, draws, PF, PA, PD, and deterministic rankings
CREATE OR REPLACE FUNCTION public.recalculate_tournament_standings(p_tournament_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tournament record;
  v_team record;
  v_mp int;
  v_w int;
  v_l int;
  v_d int;
  v_pf int;
  v_pa int;
  v_pts int;
  v_pd int;
  v_is_football boolean;
  v_count int := 0;
BEGIN
  -- Verify tournament exists
  SELECT * INTO v_tournament FROM public.tournaments WHERE id = p_tournament_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tournament % not found', p_tournament_id;
  END IF;

  v_is_football := lower(v_tournament.sport_type) = 'football';

  -- Loop through all registered teams in the tournament
  FOR v_team IN SELECT * FROM public.teams WHERE tournament_id = p_tournament_id ORDER BY name LOOP
    -- Compute matches played, wins, losses, draws for completed matches
    SELECT
      count(*),
      count(*) FILTER (WHERE winner_team_id = v_team.id),
      count(*) FILTER (WHERE loser_team_id = v_team.id),
      count(*) FILTER (WHERE is_draw = true)
    INTO v_mp, v_w, v_l, v_d
    FROM public.matches
    WHERE tournament_id = p_tournament_id
      AND status = 'completed'
      AND (team_a_id = v_team.id OR team_b_id = v_team.id);

    -- Compute Points For & Points Against from match_games
    -- (Fallback to series wins if no individual games recorded)
    SELECT
      coalesce(sum(CASE WHEN m.team_a_id = v_team.id THEN mg.team_a_score ELSE mg.team_b_score END), 0),
      coalesce(sum(CASE WHEN m.team_a_id = v_team.id THEN mg.team_b_score ELSE mg.team_a_score END), 0)
    INTO v_pf, v_pa
    FROM public.match_games mg
    JOIN public.matches m ON m.id = mg.match_id
    WHERE m.tournament_id = p_tournament_id
      AND m.status = 'completed'
      AND mg.status = 'completed'
      AND (m.team_a_id = v_team.id OR m.team_b_id = v_team.id);

    -- If no games found in match_games, calculate from match wins
    IF v_pf = 0 AND v_pa = 0 THEN
      SELECT
        coalesce(sum(CASE WHEN team_a_id = v_team.id THEN team_a_wins ELSE team_b_wins END), 0),
        coalesce(sum(CASE WHEN team_a_id = v_team.id THEN team_b_wins ELSE team_a_wins END), 0)
      INTO v_pf, v_pa
      FROM public.matches
      WHERE tournament_id = p_tournament_id
        AND status = 'completed'
        AND (team_a_id = v_team.id OR team_b_id = v_team.id);
    END IF;

    v_pd := v_pf - v_pa;

    -- Standard Tournament Points:
    -- Football: 3 for win, 1 for draw, 0 for loss
    -- Other Disciplines: 2 for win, 1 for draw, 0 for loss
    IF v_is_football THEN
      v_pts := (v_w * 3) + (v_d * 1);
    ELSE
      v_pts := (v_w * 2) + (v_d * 1);
    END IF;

    -- Upsert into public.standings
    INSERT INTO public.standings (
      tournament_id,
      team_id,
      matches_played,
      wins,
      losses,
      draws,
      points,
      points_for,
      points_against,
      point_differential,
      updated_at
    ) VALUES (
      p_tournament_id,
      v_team.id,
      v_mp,
      v_w,
      v_l,
      v_d,
      v_pts,
      v_pf,
      v_pa,
      v_pd,
      now()
    )
    ON CONFLICT (tournament_id, team_id) DO UPDATE SET
      matches_played = EXCLUDED.matches_played,
      wins = EXCLUDED.wins,
      losses = EXCLUDED.losses,
      draws = EXCLUDED.draws,
      points = EXCLUDED.points,
      points_for = EXCLUDED.points_for,
      points_against = EXCLUDED.points_against,
      point_differential = EXCLUDED.point_differential,
      updated_at = now();

    v_count := v_count + 1;
  END LOOP;

  -- Compute deterministic ranks and qualification statuses
  WITH ranked AS (
    SELECT
      s.id,
      s.points,
      s.wins,
      s.point_differential,
      s.points_for,
      tm.name,
      ROW_NUMBER() OVER (
        PARTITION BY s.tournament_id
        ORDER BY
          s.points DESC,
          s.wins DESC,
          s.point_differential DESC,
          s.points_for DESC,
          tm.name ASC
      ) AS computed_rank
    FROM public.standings s
    JOIN public.teams tm ON tm.id = s.team_id
    WHERE s.tournament_id = p_tournament_id
  )
  UPDATE public.standings s
  SET
    rank = r.computed_rank,
    is_qualified = (v_tournament.qualification_slots > 0 AND r.computed_rank <= v_tournament.qualification_slots),
    is_eliminated = (v_tournament.qualification_slots > 0 AND r.computed_rank > v_tournament.qualification_slots)
  FROM ranked r
  WHERE s.id = r.id;

  RETURN jsonb_build_object(
    'success', true,
    'tournament_id', p_tournament_id,
    'teams_ranked', v_count
  );
END;
$$;

-- 6. Stored Procedure: Finalize Match Result Transactionally
CREATE OR REPLACE FUNCTION public.finalize_match_result_transactional(
  p_match_id uuid,
  p_team_a_wins integer,
  p_team_b_wins integer,
  p_winner_team_id uuid,
  p_loser_team_id uuid,
  p_is_draw boolean DEFAULT false,
  p_game_scores jsonb DEFAULT '[]'::jsonb,
  p_admin_id uuid DEFAULT NULL,
  p_admin_name text DEFAULT 'Administrator'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_match record;
  v_tournament record;
  v_lock_key int;
  v_game jsonb;
  v_g_num int;
  v_g_score_a int;
  v_g_score_b int;
  v_g_winner uuid;
  v_is_elimination boolean;
BEGIN
  -- Concurrency control: Transaction advisory lock based on match ID hash
  v_lock_key := ('x' || substr(md5(p_match_id::text), 1, 8))::bit(32)::int;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- Fetch match
  SELECT * INTO v_match FROM public.matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found', p_match_id;
  END IF;

  -- Prevent duplicate finalization without using correction flow
  IF v_match.status = 'completed' THEN
    RAISE EXCEPTION 'Match % is already completed. Use score correction workflow to modify results.', p_match_id;
  END IF;

  -- Prevent finalizing postponed or cancelled matches directly
  IF v_match.status IN ('postponed', 'cancelled') THEN
    RAISE EXCEPTION 'Match % is % and cannot be finalized directly. Reschedule or activate it first.', p_match_id, v_match.status;
  END IF;

  -- Fetch tournament
  SELECT * INTO v_tournament FROM public.tournaments WHERE id = v_match.tournament_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parent tournament not found';
  END IF;

  -- Prevent finalization if tournament is already completed or cancelled
  IF v_tournament.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Cannot record match result on a % tournament', v_tournament.status;
  END IF;

  -- Elimination format validation: Must have a clear winner (cannot be a draw)
  v_is_elimination := v_match.bracket_type IN ('upper', 'lower', 'final')
    OR v_tournament.format IN ('single_elimination', 'double_elimination');

  IF v_is_elimination THEN
    IF p_is_draw THEN
      RAISE EXCEPTION 'Draws are strictly prohibited in elimination bracket matches';
    END IF;
    IF p_winner_team_id IS NULL THEN
      RAISE EXCEPTION 'Elimination matches require a valid winning team';
    END IF;
  END IF;

  -- Validate participant logic
  IF v_match.team_a_id IS NOT NULL AND v_match.team_b_id IS NOT NULL AND v_match.team_a_id = v_match.team_b_id THEN
    RAISE EXCEPTION 'A team cannot play against itself';
  END IF;

  -- Update the match record
  UPDATE public.matches
  SET
    team_a_wins = p_team_a_wins,
    team_b_wins = p_team_b_wins,
    winner_team_id = p_winner_team_id,
    loser_team_id = p_loser_team_id,
    is_draw = coalesce(p_is_draw, false),
    status = 'completed',
    completed_at = now(),
    updated_at = now()
  WHERE id = p_match_id;

  -- Insert/update individual match_games if provided
  IF jsonb_array_length(p_game_scores) > 0 THEN
    FOR v_game IN SELECT * FROM jsonb_array_elements(p_game_scores) LOOP
      v_g_num := (v_game->>'game_number')::int;
      v_g_score_a := (v_game->>'team_a_score')::int;
      v_g_score_b := (v_game->>'team_b_score')::int;
      v_g_winner := CASE WHEN (v_game->>'winner_team_id') IS NOT NULL AND (v_game->>'winner_team_id') <> ''
                         THEN (v_game->>'winner_team_id')::uuid
                         ELSE NULL END;

      INSERT INTO public.match_games (
        match_id,
        game_number,
        team_a_score,
        team_b_score,
        winner_team_id,
        status,
        completed_at,
        created_at,
        updated_at
      ) VALUES (
        p_match_id,
        v_g_num,
        v_g_score_a,
        v_g_score_b,
        v_g_winner,
        'completed',
        now(),
        now(),
        now()
      )
      ON CONFLICT (match_id, game_number) DO UPDATE SET
        team_a_score = EXCLUDED.team_a_score,
        team_b_score = EXCLUDED.team_b_score,
        winner_team_id = EXCLUDED.winner_team_id,
        status = 'completed',
        completed_at = now(),
        updated_at = now();
    END LOOP;
  END IF;

  -- If Round Robin or League, immediately synchronize standings
  IF v_tournament.format IN ('round_robin', 'league') THEN
    PERFORM public.recalculate_tournament_standings(v_tournament.id);
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'status', 'completed',
    'winner_team_id', p_winner_team_id,
    'loser_team_id', p_loser_team_id,
    'is_draw', coalesce(p_is_draw, false)
  );
END;
$$;

-- 7. Stored Procedure: Score Correction Transactional Workflow
CREATE OR REPLACE FUNCTION public.correct_match_score_transactional(
  p_match_id uuid,
  p_updated_team_a_wins integer,
  p_updated_team_b_wins integer,
  p_updated_winner_team_id uuid,
  p_updated_loser_team_id uuid,
  p_is_draw boolean DEFAULT false,
  p_game_scores jsonb DEFAULT '[]'::jsonb,
  p_reason text DEFAULT '',
  p_admin_id uuid DEFAULT NULL,
  p_admin_name text DEFAULT 'Administrator'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_match record;
  v_tournament record;
  v_lock_key int;
  v_game jsonb;
  v_g_num int;
  v_g_score_a int;
  v_g_score_b int;
  v_g_prev_score_a int;
  v_g_prev_score_b int;
  v_g_winner uuid;
  v_downstream_active int := 0;
BEGIN
  -- Validate mandatory correction reason
  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'A non-empty correction reason is strictly mandatory for score corrections';
  END IF;

  -- Concurrency lock
  v_lock_key := ('x' || substr(md5(p_match_id::text), 1, 8))::bit(32)::int;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  -- Fetch match
  SELECT * INTO v_match FROM public.matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found', p_match_id;
  END IF;

  -- Match must be completed to perform a correction
  IF v_match.status <> 'completed' THEN
    RAISE EXCEPTION 'Match % is not completed. Use standard result recording.', p_match_id;
  END IF;

  SELECT * INTO v_tournament FROM public.tournaments WHERE id = v_match.tournament_id;

  -- Downstream conflict check:
  -- If winner changed, check if downstream matches that rely on this match's winner have already been played
  IF v_match.winner_team_id IS DISTINCT FROM p_updated_winner_team_id AND v_match.winner_team_id IS NOT NULL THEN
    -- Check if previous winner has played in subsequent rounds of this tournament
    SELECT count(*) INTO v_downstream_active
    FROM public.matches
    WHERE tournament_id = v_match.tournament_id
      AND round_number > v_match.round_number
      AND status IN ('ongoing', 'completed')
      AND (team_a_id = v_match.winner_team_id OR team_b_id = v_match.winner_team_id);

    IF v_downstream_active > 0 THEN
      RAISE EXCEPTION 'Cannot automatically change winner: % downstream match(es) in later rounds have already started or concluded with the previous winner. Correct downstream fixtures first.', v_downstream_active;
    END IF;
  END IF;

  -- Record audit trail in public.score_correction_history
  INSERT INTO public.score_correction_history (
    match_id,
    game_number,
    correction_type,
    previous_team_a_score,
    previous_team_b_score,
    updated_team_a_score,
    updated_team_b_score,
    previous_team_a_wins,
    previous_team_b_wins,
    updated_team_a_wins,
    updated_team_b_wins,
    previous_winner_team_id,
    updated_winner_team_id,
    corrected_by,
    admin_name,
    reason,
    corrected_at
  ) VALUES (
    p_match_id,
    0, -- 0 designates match-level series correction
    'match_result',
    v_match.team_a_wins,
    v_match.team_b_wins,
    p_updated_team_a_wins,
    p_updated_team_b_wins,
    v_match.team_a_wins,
    v_match.team_b_wins,
    p_updated_team_a_wins,
    p_updated_team_b_wins,
    v_match.winner_team_id,
    p_updated_winner_team_id,
    p_admin_id,
    coalesce(p_admin_name, 'Administrator'),
    p_reason,
    now()
  );

  -- Record game-by-game corrections if game scores passed
  IF jsonb_array_length(p_game_scores) > 0 THEN
    FOR v_game IN SELECT * FROM jsonb_array_elements(p_game_scores) LOOP
      v_g_num := (v_game->>'game_number')::int;
      v_g_score_a := (v_game->>'team_a_score')::int;
      v_g_score_b := (v_game->>'team_b_score')::int;
      v_g_winner := CASE WHEN (v_game->>'winner_team_id') IS NOT NULL AND (v_game->>'winner_team_id') <> ''
                         THEN (v_game->>'winner_team_id')::uuid
                         ELSE NULL END;

      -- Check previous game scores
      SELECT team_a_score, team_b_score INTO v_g_prev_score_a, v_g_prev_score_b
      FROM public.match_games
      WHERE match_id = p_match_id AND game_number = v_g_num;

      INSERT INTO public.match_games (
        match_id,
        game_number,
        team_a_score,
        team_b_score,
        winner_team_id,
        status,
        completed_at,
        created_at,
        updated_at
      ) VALUES (
        p_match_id,
        v_g_num,
        v_g_score_a,
        v_g_score_b,
        v_g_winner,
        'completed',
        now(),
        now(),
        now()
      )
      ON CONFLICT (match_id, game_number) DO UPDATE SET
        team_a_score = EXCLUDED.team_a_score,
        team_b_score = EXCLUDED.team_b_score,
        winner_team_id = EXCLUDED.winner_team_id,
        status = 'completed',
        completed_at = now(),
        updated_at = now();

      -- Log individual game correction if scores changed
      IF v_g_prev_score_a IS DISTINCT FROM v_g_score_a OR v_g_prev_score_b IS DISTINCT FROM v_g_score_b THEN
        INSERT INTO public.score_correction_history (
          match_id,
          game_number,
          correction_type,
          previous_team_a_score,
          previous_team_b_score,
          updated_team_a_score,
          updated_team_b_score,
          corrected_by,
          admin_name,
          reason,
          corrected_at
        ) VALUES (
          p_match_id,
          v_g_num,
          'game_score',
          coalesce(v_g_prev_score_a, 0),
          coalesce(v_g_prev_score_b, 0),
          v_g_score_a,
          v_g_score_b,
          p_admin_id,
          coalesce(p_admin_name, 'Administrator'),
          p_reason,
          now()
        );
      END IF;
    END LOOP;
  END IF;

  -- Update match record
  UPDATE public.matches
  SET
    team_a_wins = p_updated_team_a_wins,
    team_b_wins = p_updated_team_b_wins,
    winner_team_id = p_updated_winner_team_id,
    loser_team_id = p_updated_loser_team_id,
    is_draw = coalesce(p_is_draw, false),
    updated_at = now()
  WHERE id = p_match_id;

  -- Synchronize standings if round robin or league
  IF v_tournament.format IN ('round_robin', 'league') THEN
    PERFORM public.recalculate_tournament_standings(v_tournament.id);
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'match_id', p_match_id,
    'updated_winner_team_id', p_updated_winner_team_id,
    'reason', p_reason
  );
END;
$$;

-- 8. Stored Procedure: Complete Tournament Transactional
CREATE OR REPLACE FUNCTION public.complete_tournament_transactional(
  p_tournament_id uuid,
  p_admin_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tournament record;
  v_uncompleted_count int;
  v_champion_team_id uuid;
  v_runner_up_team_id uuid;
  v_gf_match record;
  v_rank1 record;
  v_rank2 record;
BEGIN
  SELECT * INTO v_tournament FROM public.tournaments WHERE id = p_tournament_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tournament % not found', p_tournament_id;
  END IF;

  IF v_tournament.status = 'completed' THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_completed', true,
      'completed_at', v_tournament.completed_at
    );
  END IF;

  -- Check uncompleted matches (excluding cancelled / unneeded reset)
  SELECT count(*) INTO v_uncompleted_count
  FROM public.matches
  WHERE tournament_id = p_tournament_id
    AND status NOT IN ('completed', 'cancelled')
    AND bracket_node_id <> 'GF-RESET'; -- reset final only required if triggered

  IF v_uncompleted_count > 0 THEN
    RAISE EXCEPTION 'Cannot complete tournament: % required match(es) are still pending or scheduled', v_uncompleted_count;
  END IF;

  -- Determine Champion and Runner-up
  IF v_tournament.format IN ('single_elimination', 'double_elimination') THEN
    -- Check GF-RESET first if played and completed
    SELECT * INTO v_gf_match
    FROM public.matches
    WHERE tournament_id = p_tournament_id
      AND bracket_node_id = 'GF-RESET'
      AND status = 'completed';

    IF NOT FOUND THEN
      -- Standard GF or Single Elimination Final
      SELECT * INTO v_gf_match
      FROM public.matches
      WHERE tournament_id = p_tournament_id
        AND (bracket_node_id IN ('GF-M1', 'FINAL-M1') OR bracket_type = 'final')
        AND status = 'completed'
      ORDER BY round_number DESC
      LIMIT 1;
    END IF;

    IF FOUND THEN
      v_champion_team_id := v_gf_match.winner_team_id;
      v_runner_up_team_id := v_gf_match.loser_team_id;
    END IF;
  ELSE
    -- Round Robin / League: Determine from standings
    PERFORM public.recalculate_tournament_standings(p_tournament_id);
    SELECT team_id INTO v_champion_team_id FROM public.standings WHERE tournament_id = p_tournament_id AND rank = 1 LIMIT 1;
    SELECT team_id INTO v_runner_up_team_id FROM public.standings WHERE tournament_id = p_tournament_id AND rank = 2 LIMIT 1;
  END IF;

  -- Mark tournament completed
  UPDATE public.tournaments
  SET
    status = 'completed',
    completed_at = now(),
    updated_at = now()
  WHERE id = p_tournament_id;

  -- Record official award for Champion if determined
  IF v_champion_team_id IS NOT NULL THEN
    INSERT INTO public.tournament_awards (
      tournament_id,
      title,
      team_id,
      created_at
    ) VALUES (
      p_tournament_id,
      'Tournament Champion',
      v_champion_team_id,
      now()
    )
    ON CONFLICT DO NOTHING;
  END IF;

  -- Record official award for Runner-up if determined
  IF v_runner_up_team_id IS NOT NULL THEN
    INSERT INTO public.tournament_awards (
      tournament_id,
      title,
      team_id,
      created_at
    ) VALUES (
      p_tournament_id,
      'Runner-Up (2nd Place)',
      v_runner_up_team_id,
      now()
    )
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'tournament_id', p_tournament_id,
    'status', 'completed',
    'completed_at', now(),
    'champion_team_id', v_champion_team_id,
    'runner_up_team_id', v_runner_up_team_id
  );
END;
$$;

-- 9. Grants and Security Permissions
GRANT EXECUTE ON FUNCTION public.recalculate_tournament_standings(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.recalculate_tournament_standings(uuid) TO service_role;

GRANT EXECUTE ON FUNCTION public.finalize_match_result_transactional(uuid, integer, integer, uuid, uuid, boolean, jsonb, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_match_result_transactional(uuid, integer, integer, uuid, uuid, boolean, jsonb, uuid, text) TO service_role;

GRANT EXECUTE ON FUNCTION public.correct_match_score_transactional(uuid, integer, integer, uuid, uuid, boolean, jsonb, text, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.correct_match_score_transactional(uuid, integer, integer, uuid, uuid, boolean, jsonb, text, uuid, text) TO service_role;

GRANT EXECUTE ON FUNCTION public.complete_tournament_transactional(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_tournament_transactional(uuid, uuid) TO service_role;

-- Revoke execute from public/anon on mutating procedures
REVOKE EXECUTE ON FUNCTION public.finalize_match_result_transactional(uuid, integer, integer, uuid, uuid, boolean, jsonb, uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.correct_match_score_transactional(uuid, integer, integer, uuid, uuid, boolean, jsonb, text, uuid, text) FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.complete_tournament_transactional(uuid, uuid) FROM anon, public;

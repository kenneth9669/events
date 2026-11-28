-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261128000009_stage07_scheduling.sql
-- Description: Stage 07 Match Scheduling, Conflict Detection & History:
--   1. Relaxes match_schedule_history.changed_by to allow NULL for system/testing.
--   2. Inserts canonical municipal venues if not present.
--   3. Upgrades schedule_match_transactional to properly exclude 'postponed'
--      matches from blocking venues and teams.
--   4. Creates public.postpone_match() stored procedure.
--   5. Creates public.check_schedule_conflicts() preview function.
-- ==============================================================================

-- 1. Relax changed_by in match_schedule_history to allow NULL
ALTER TABLE public.match_schedule_history
  ALTER COLUMN changed_by DROP NOT NULL;

-- 2. Seed canonical municipal sports and civic venues if table is empty
INSERT INTO public.venues (id, name, address)
VALUES
  ('11111111-1111-1111-1111-111111111001', 'Magsaysay City Gymnasium', 'Rizal St., Poblacion, Magsaysay City'),
  ('11111111-1111-1111-1111-111111111002', 'Youth Cyber Hub', 'Youth Development Center 2F, Magsaysay City'),
  ('11111111-1111-1111-1111-111111111003', 'Magsaysay Sports Complex Court B', 'Sports Complex, Barangay San Isidro, Magsaysay City'),
  ('11111111-1111-1111-1111-111111111004', 'Municipal Football Field', 'Poblacion East Athletic Grounds, Magsaysay City'),
  ('11111111-1111-1111-1111-111111111005', 'Magsaysay Municipal Plaza', 'Plaza Grounds, Poblacion, Magsaysay City'),
  ('11111111-1111-1111-1111-111111111006', 'Barangay Baywalk Park', 'Coastal Highway, Barangay Poblacion, Magsaysay City'),
  ('11111111-1111-1111-1111-111111111007', 'Civic Center Auditorium', 'City Hall Complex, Magsaysay City')
ON CONFLICT (id) DO NOTHING;

-- 3. Upgrade Transactional Match Scheduling Procedure
CREATE OR REPLACE FUNCTION public.schedule_match_transactional(
  p_match_id uuid,
  p_tournament_id uuid,
  p_venue_id uuid,
  p_team_a_id uuid,
  p_team_b_id uuid,
  p_scheduled_time timestamptz,
  p_estimated_duration_minutes integer DEFAULT 120,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_scheduled_end_time timestamptz;
  v_lock_keys bigint[];
  v_key bigint;
  v_conflict_record record;
  v_old_match record;
  v_admin_id uuid := auth.uid();
  v_admin_name text;
BEGIN
  -- 1. Security verification: caller must be active admin if auth context exists
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only active administrators can schedule matches.';
  END IF;

  IF v_admin_id IS NOT NULL THEN
    SELECT full_name INTO v_admin_name FROM public.admin_profiles WHERE id = v_admin_id;
  END IF;

  -- 2. Input validation
  IF p_scheduled_time IS NULL THEN
    RAISE EXCEPTION 'Scheduled time cannot be null.';
  END IF;

  IF p_estimated_duration_minutes <= 0 THEN
    RAISE EXCEPTION 'Estimated duration must be positive.';
  END IF;

  v_scheduled_end_time := p_scheduled_time + (p_estimated_duration_minutes || ' minutes')::interval;

  IF v_scheduled_end_time <= p_scheduled_time THEN
    RAISE EXCEPTION 'Invalid schedule: End time must be strictly after start time.';
  END IF;

  IF p_team_a_id IS NOT NULL AND p_team_b_id IS NOT NULL AND p_team_a_id = p_team_b_id THEN
    RAISE EXCEPTION 'A team cannot play against itself.';
  END IF;

  -- Verify teams belong to the tournament
  IF p_team_a_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.teams WHERE id = p_team_a_id AND tournament_id = p_tournament_id
  ) THEN
    RAISE EXCEPTION 'Team A does not belong to tournament %', p_tournament_id;
  END IF;

  IF p_team_b_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.teams WHERE id = p_team_b_id AND tournament_id = p_tournament_id
  ) THEN
    RAISE EXCEPTION 'Team B does not belong to tournament %', p_tournament_id;
  END IF;

  -- 3. Deadlock prevention: collect all lock keys and sort them ascending
  v_lock_keys := ARRAY[]::bigint[];

  IF p_venue_id IS NOT NULL THEN
    v_lock_keys := array_append(v_lock_keys, public.uuid_to_advisory_key(p_venue_id));
  END IF;

  IF p_team_a_id IS NOT NULL THEN
    v_lock_keys := array_append(v_lock_keys, public.uuid_to_advisory_key(p_team_a_id));
  END IF;

  IF p_team_b_id IS NOT NULL THEN
    v_lock_keys := array_append(v_lock_keys, public.uuid_to_advisory_key(p_team_b_id));
  END IF;

  SELECT array_agg(k ORDER BY k) INTO v_lock_keys
  FROM unnest(v_lock_keys) AS k;

  IF v_lock_keys IS NOT NULL THEN
    FOREACH v_key IN ARRAY v_lock_keys LOOP
      PERFORM pg_advisory_xact_lock(v_key);
    END LOOP;
  END IF;

  -- 4. Check for Venue conflicts against other Matches
  -- Exclude completed, cancelled, and postponed matches!
  -- Half-open intervals: [start, end)
  IF p_venue_id IS NOT NULL THEN
    SELECT m.id, m.match_number, m.bracket_node_id, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE m.venue_id = p_venue_id
      AND (p_match_id IS NULL OR m.id <> p_match_id)
      AND m.status NOT IN ('completed', 'cancelled', 'postponed')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Venue conflict: Match % in "%" is already scheduled at this venue during the selected time interval.',
        COALESCE(v_conflict_record.bracket_node_id, '#' || v_conflict_record.match_number), v_conflict_record.title;
    END IF;

    -- Check Venue conflicts against Events
    SELECT e.id, e.title INTO v_conflict_record
    FROM public.events e
    WHERE e.venue_id = p_venue_id
      AND e.status NOT IN ('completed', 'cancelled')
      AND tstzrange(e.start_time, e.end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Venue conflict: Community Event "%" is already scheduled at this venue during the selected time interval.',
        v_conflict_record.title;
    END IF;
  END IF;

  -- 5. Check Team A conflicts against other active matches
  IF p_team_a_id IS NOT NULL THEN
    SELECT m.id, m.match_number, m.bracket_node_id, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE (m.team_a_id = p_team_a_id OR m.team_b_id = p_team_a_id)
      AND (p_match_id IS NULL OR m.id <> p_match_id)
      AND m.status NOT IN ('completed', 'cancelled', 'postponed')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Team conflict: Team A is already scheduled in Match % of "%" during the selected time interval.',
        COALESCE(v_conflict_record.bracket_node_id, '#' || v_conflict_record.match_number), v_conflict_record.title;
    END IF;
  END IF;

  -- 6. Check Team B conflicts against other active matches
  IF p_team_b_id IS NOT NULL THEN
    SELECT m.id, m.match_number, m.bracket_node_id, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE (m.team_a_id = p_team_b_id OR m.team_b_id = p_team_b_id)
      AND (p_match_id IS NULL OR m.id <> p_match_id)
      AND m.status NOT IN ('completed', 'cancelled', 'postponed')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Team conflict: Team B is already scheduled in Match % of "%" during the selected time interval.',
        COALESCE(v_conflict_record.bracket_node_id, '#' || v_conflict_record.match_number), v_conflict_record.title;
    END IF;
  END IF;

  -- 7. Perform the transactional update or insert
  IF p_match_id IS NOT NULL THEN
    SELECT scheduled_time, venue_id INTO v_old_match
    FROM public.matches
    WHERE id = p_match_id;

    UPDATE public.matches
    SET
      scheduled_time = p_scheduled_time,
      estimated_duration_minutes = p_estimated_duration_minutes,
      venue_id = p_venue_id,
      team_a_id = COALESCE(p_team_a_id, team_a_id),
      team_b_id = COALESCE(p_team_b_id, team_b_id),
      status = 'scheduled',
      cancellation_reason = NULL,
      updated_at = now()
    WHERE id = p_match_id;

    -- Record in schedule history if schedule or venue changed
    IF v_old_match.scheduled_time IS DISTINCT FROM p_scheduled_time OR v_old_match.venue_id IS DISTINCT FROM p_venue_id THEN
      INSERT INTO public.match_schedule_history (
        match_id,
        previous_scheduled_time,
        new_scheduled_time,
        previous_venue_id,
        new_venue_id,
        reason,
        changed_by
      ) VALUES (
        p_match_id,
        v_old_match.scheduled_time,
        p_scheduled_time,
        v_old_match.venue_id,
        p_venue_id,
        p_reason,
        v_admin_id
      );
    END IF;
  ELSE
    INSERT INTO public.matches (
      tournament_id,
      venue_id,
      team_a_id,
      team_b_id,
      scheduled_time,
      estimated_duration_minutes,
      status,
      publication_status
    ) VALUES (
      p_tournament_id,
      p_venue_id,
      p_team_a_id,
      p_team_b_id,
      p_scheduled_time,
      p_estimated_duration_minutes,
      'scheduled',
      'draft'
    )
    RETURNING id INTO p_match_id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'success',
    'match_id', p_match_id,
    'scheduled_time', p_scheduled_time,
    'scheduled_end_time', v_scheduled_end_time,
    'venue_id', p_venue_id
  );
END;
$$;

-- 4. Postpone Match Stored Procedure
CREATE OR REPLACE FUNCTION public.postpone_match(
  p_match_id uuid,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old_match record;
  v_admin_id uuid := auth.uid();
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only active administrators can postpone matches.';
  END IF;

  IF p_reason IS NULL OR trim(p_reason) = '' THEN
    RAISE EXCEPTION 'A valid postponement reason is required.';
  END IF;

  SELECT id, tournament_id, scheduled_time, venue_id, status INTO v_old_match
  FROM public.matches
  WHERE id = p_match_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match with id % not found.', p_match_id;
  END IF;

  IF v_old_match.status = 'completed' THEN
    RAISE EXCEPTION 'Cannot postpone a completed match.';
  END IF;

  -- Update match status to postponed and record reason
  UPDATE public.matches
  SET
    status = 'postponed',
    cancellation_reason = p_reason,
    updated_at = now()
  WHERE id = p_match_id;

  -- Log into schedule history
  INSERT INTO public.match_schedule_history (
    match_id,
    previous_scheduled_time,
    new_scheduled_time,
    previous_venue_id,
    new_venue_id,
    reason,
    changed_by
  ) VALUES (
    p_match_id,
    v_old_match.scheduled_time,
    NULL,
    v_old_match.venue_id,
    v_old_match.venue_id,
    'POSTPONED: ' || p_reason,
    v_admin_id
  );

  RETURN jsonb_build_object(
    'status', 'success',
    'match_id', p_match_id,
    'match_status', 'postponed',
    'reason', p_reason
  );
END;
$$;

-- 5. Preview Conflict Detection Function (Non-modifying)
CREATE OR REPLACE FUNCTION public.check_schedule_conflicts(
  p_match_id uuid,
  p_venue_id uuid,
  p_team_a_id uuid,
  p_team_b_id uuid,
  p_scheduled_time timestamptz,
  p_estimated_duration_minutes integer DEFAULT 120
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_scheduled_end_time timestamptz;
  v_conflicts jsonb := '[]'::jsonb;
  v_record record;
BEGIN
  IF p_scheduled_time IS NULL THEN
    RETURN jsonb_build_array(jsonb_build_object(
      'conflict_type', 'INVALID_START_TIME',
      'message', 'Scheduled start time is required.'
    ));
  END IF;

  v_scheduled_end_time := p_scheduled_time + (COALESCE(p_estimated_duration_minutes, 120) || ' minutes')::interval;

  -- Check Venue against active Matches
  IF p_venue_id IS NOT NULL THEN
    FOR v_record IN
      SELECT m.id, m.match_number, m.bracket_node_id, t.title, m.scheduled_time, m.scheduled_end_time, v.name as venue_name
      FROM public.matches m
      JOIN public.tournaments t ON t.id = m.tournament_id
      LEFT JOIN public.venues v ON v.id = m.venue_id
      WHERE m.venue_id = p_venue_id
        AND (p_match_id IS NULL OR m.id <> p_match_id)
        AND m.status NOT IN ('completed', 'cancelled', 'postponed')
        AND m.scheduled_time IS NOT NULL
        AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LOOP
      v_conflicts := v_conflicts || jsonb_build_object(
        'conflict_type', 'VENUE_OVERLAP',
        'conflicting_id', v_record.id,
        'conflicting_title', v_record.title || ' (' || COALESCE(v_record.bracket_node_id, '#' || v_record.match_number) || ')',
        'venue_name', v_record.venue_name,
        'start_time', v_record.scheduled_time,
        'end_time', v_record.scheduled_end_time,
        'message', 'Venue is already booked for match ' || COALESCE(v_record.bracket_node_id, '#' || v_record.match_number) || ' in "' || v_record.title || '"'
      );
    END LOOP;

    -- Check Venue against Community Events
    FOR v_record IN
      SELECT e.id, e.title, e.start_time, e.end_time, v.name as venue_name
      FROM public.events e
      LEFT JOIN public.venues v ON v.id = e.venue_id
      WHERE e.venue_id = p_venue_id
        AND e.status NOT IN ('completed', 'cancelled')
        AND tstzrange(e.start_time, e.end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LOOP
      v_conflicts := v_conflicts || jsonb_build_object(
        'conflict_type', 'VENUE_EVENT_OVERLAP',
        'conflicting_id', v_record.id,
        'conflicting_title', v_record.title,
        'venue_name', v_record.venue_name,
        'start_time', v_record.start_time,
        'end_time', v_record.end_time,
        'message', 'Venue is already reserved for community event "' || v_record.title || '"'
      );
    END LOOP;
  END IF;

  -- Check Team A Overlaps
  IF p_team_a_id IS NOT NULL THEN
    FOR v_record IN
      SELECT m.id, m.match_number, m.bracket_node_id, t.title, m.scheduled_time, m.scheduled_end_time, tm.name as team_name
      FROM public.matches m
      JOIN public.tournaments t ON t.id = m.tournament_id
      JOIN public.teams tm ON tm.id = p_team_a_id
      WHERE (m.team_a_id = p_team_a_id OR m.team_b_id = p_team_a_id)
        AND (p_match_id IS NULL OR m.id <> p_match_id)
        AND m.status NOT IN ('completed', 'cancelled', 'postponed')
        AND m.scheduled_time IS NOT NULL
        AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LOOP
      v_conflicts := v_conflicts || jsonb_build_object(
        'conflict_type', 'TEAM_A_BUSY',
        'conflicting_id', v_record.id,
        'conflicting_title', v_record.title || ' (' || COALESCE(v_record.bracket_node_id, '#' || v_record.match_number) || ')',
        'team_name', v_record.team_name,
        'start_time', v_record.scheduled_time,
        'end_time', v_record.scheduled_end_time,
        'message', 'Team "' || v_record.team_name || '" is already playing in match ' || COALESCE(v_record.bracket_node_id, '#' || v_record.match_number)
      );
    END LOOP;
  END IF;

  -- Check Team B Overlaps
  IF p_team_b_id IS NOT NULL THEN
    FOR v_record IN
      SELECT m.id, m.match_number, m.bracket_node_id, t.title, m.scheduled_time, m.scheduled_end_time, tm.name as team_name
      FROM public.matches m
      JOIN public.tournaments t ON t.id = m.tournament_id
      JOIN public.teams tm ON tm.id = p_team_b_id
      WHERE (m.team_a_id = p_team_b_id OR m.team_b_id = p_team_b_id)
        AND (p_match_id IS NULL OR m.id <> p_match_id)
        AND m.status NOT IN ('completed', 'cancelled', 'postponed')
        AND m.scheduled_time IS NOT NULL
        AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LOOP
      v_conflicts := v_conflicts || jsonb_build_object(
        'conflict_type', 'TEAM_B_BUSY',
        'conflicting_id', v_record.id,
        'conflicting_title', v_record.title || ' (' || COALESCE(v_record.bracket_node_id, '#' || v_record.match_number) || ')',
        'team_name', v_record.team_name,
        'start_time', v_record.scheduled_time,
        'end_time', v_record.scheduled_end_time,
        'message', 'Team "' || v_record.team_name || '" is already playing in match ' || COALESCE(v_record.bracket_node_id, '#' || v_record.match_number)
      );
    END LOOP;
  END IF;

  RETURN v_conflicts;
END;
$$;

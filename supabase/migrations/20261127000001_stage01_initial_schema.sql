-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Stage 1: Initial Database Schema, Security, RLS & Concurrency Protection
-- Migration: 20261127000001_stage01_initial_schema.sql
-- ==============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- ==============================================================================
-- 1. CORE APPLICATION TABLES (13 APPLICATION + 1 SUPPORTING QUEUE = 14 TABLES)
-- ==============================================================================

-- 1. Administrator Profiles (linked to auth.users)
CREATE TABLE public.admin_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text UNIQUE NOT NULL,
  role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  is_active boolean NOT NULL DEFAULT true,
  is_locked boolean NOT NULL DEFAULT false,
  locked_until timestamptz,
  failed_login_attempts integer NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Venues (Preserves name and physical address; interactive mapping coordinates removed)
CREATE TABLE public.venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Community Events
CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  category text NOT NULL DEFAULT 'Community',
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  venue_name text NOT NULL,
  poster_url text,
  poster_storage_path text,
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_event_time_range CHECK (end_time > start_time)
);

-- 4. Tournaments
CREATE TABLE public.tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  sport_type text NOT NULL,
  format text NOT NULL CHECK (format IN ('round_robin', 'league', 'single_elimination', 'double_elimination')),
  rules text,
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  start_date date NOT NULL,
  end_date date,
  qualification_slots integer NOT NULL DEFAULT 0 CHECK (qualification_slots >= 0),
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_tournament_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

-- 5. Participating Teams
CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  name text NOT NULL,
  organization text,
  logo_url text,
  logo_storage_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Tournament Matches (Fixtures / Series Level)
CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_number integer NOT NULL DEFAULT 1 CHECK (round_number >= 1),
  match_number integer NOT NULL DEFAULT 1 CHECK (match_number >= 1),
  bracket_type text NOT NULL DEFAULT 'upper' CHECK (bracket_type IN ('upper', 'lower', 'final', 'round_robin')),
  bracket_node_id text,
  series_format text NOT NULL DEFAULT 'best_of_1' CHECK (series_format IN ('best_of_1', 'best_of_3', 'best_of_5', 'best_of_7', 'best_of_custom')),
  custom_best_of_target integer CHECK (custom_best_of_target IS NULL OR custom_best_of_target > 0),
  team_a_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_b_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_a_wins integer NOT NULL DEFAULT 0 CHECK (team_a_wins >= 0),
  team_b_wins integer NOT NULL DEFAULT 0 CHECK (team_b_wins >= 0),
  winner_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  loser_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  scheduled_time timestamptz,
  estimated_duration_minutes integer NOT NULL DEFAULT 120 CHECK (estimated_duration_minutes > 0),
  scheduled_end_time timestamptz,
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'ongoing', 'completed', 'postponed', 'cancelled')),
  cancellation_reason text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_match_teams_distinct CHECK (team_a_id IS NULL OR team_b_id IS NULL OR team_a_id <> team_b_id)
);

-- 7. Match Schedule History (Audit log for scheduling modifications)
CREATE TABLE public.match_schedule_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  previous_scheduled_time timestamptz,
  new_scheduled_time timestamptz,
  previous_venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  new_venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  reason text,
  changed_by uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Match Games (Individual games within a series)
CREATE TABLE public.match_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_number integer NOT NULL DEFAULT 1 CHECK (game_number >= 1),
  team_a_score integer NOT NULL DEFAULT 0 CHECK (team_a_score >= 0),
  team_b_score integer NOT NULL DEFAULT 0 CHECK (team_b_score >= 0),
  winner_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'postponed', 'cancelled')),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_match_game_number UNIQUE (match_id, game_number)
);

-- 9. Score Correction History (Audit log for verified post-game score changes)
CREATE TABLE public.score_correction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_id uuid REFERENCES public.match_games(id) ON DELETE SET NULL,
  game_number integer NOT NULL CHECK (game_number >= 1),
  previous_team_a_score integer NOT NULL CHECK (previous_team_a_score >= 0),
  previous_team_b_score integer NOT NULL CHECK (previous_team_b_score >= 0),
  updated_team_a_score integer NOT NULL CHECK (updated_team_a_score >= 0),
  updated_team_b_score integer NOT NULL CHECK (updated_team_b_score >= 0),
  corrected_by uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE RESTRICT,
  admin_name text NOT NULL,
  reason text NOT NULL,
  corrected_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Standings (Round Robin & League Points Tables)
CREATE TABLE public.standings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  matches_played integer NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses integer NOT NULL DEFAULT 0 CHECK (losses >= 0),
  points integer NOT NULL DEFAULT 0 CHECK (points >= 0),
  points_for integer NOT NULL DEFAULT 0 CHECK (points_for >= 0),
  points_against integer NOT NULL DEFAULT 0 CHECK (points_against >= 0),
  point_differential integer NOT NULL DEFAULT 0,
  rank integer CHECK (rank IS NULL OR rank >= 1),
  is_qualified boolean NOT NULL DEFAULT false,
  is_eliminated boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tournament_team_standing UNIQUE (tournament_id, team_id)
);

-- 11. Tournament Awards & Champions
CREATE TABLE public.tournament_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  title text NOT NULL,
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  recipient_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 12. Admin Activity Logs
CREATE TABLE public.admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE CASCADE,
  admin_name text NOT NULL,
  action text NOT NULL,
  affected_record_type text NOT NULL,
  affected_record_id uuid,
  previous_values jsonb,
  updated_values jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Storage Deletion Queue (Supporting operational queue for asynchronous asset cleanup)
CREATE TABLE public.storage_deletion_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL CHECK (bucket_id IN ('event-posters', 'team-logos')),
  object_path text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

-- ==============================================================================
-- 2. SPECIALIZED PERFORMANCE, DUPLICATE CHECK & CONFLICT INDEXES
-- ==============================================================================

-- Admin lookup
CREATE INDEX idx_admin_profiles_email ON public.admin_profiles (lower(email));

-- Venue lookup
CREATE INDEX idx_venues_name ON public.venues (name);

-- Public lookup filters (strictly published records only)
CREATE INDEX idx_events_public_lookup ON public.events (publication_status, start_time)
  WHERE publication_status = 'published';

CREATE INDEX idx_tournaments_public_lookup ON public.tournaments (publication_status, status)
  WHERE publication_status = 'published';

CREATE INDEX idx_matches_public_lookup ON public.matches (publication_status, scheduled_time)
  WHERE publication_status = 'published';

-- Duplicate team detection per tournament (case-insensitive and trimmed)
CREATE INDEX idx_teams_duplicate_check ON public.teams (tournament_id, lower(trim(name)));

-- Schedule interval conflict indexes using GiST & btree_gist
CREATE INDEX idx_events_venue_schedule_gist ON public.events
  USING gist (venue_id, tstzrange(start_time, end_time, '[)'))
  WHERE status NOT IN ('completed', 'cancelled') AND venue_id IS NOT NULL;

CREATE INDEX idx_matches_venue_schedule_gist ON public.matches
  USING gist (venue_id, tstzrange(scheduled_time, scheduled_end_time, '[)'))
  WHERE status NOT IN ('completed', 'cancelled') AND venue_id IS NOT NULL AND scheduled_time IS NOT NULL;

CREATE INDEX idx_matches_team_a_schedule_gist ON public.matches
  USING gist (team_a_id, tstzrange(scheduled_time, scheduled_end_time, '[)'))
  WHERE status NOT IN ('completed', 'cancelled') AND team_a_id IS NOT NULL AND scheduled_time IS NOT NULL;

CREATE INDEX idx_matches_team_b_schedule_gist ON public.matches
  USING gist (team_b_id, tstzrange(scheduled_time, scheduled_end_time, '[)'))
  WHERE status NOT IN ('completed', 'cancelled') AND team_b_id IS NOT NULL AND scheduled_time IS NOT NULL;

-- Audit and relation indexes
CREATE INDEX idx_match_schedule_history_match ON public.match_schedule_history (match_id, created_at DESC);
CREATE INDEX idx_score_correction_history_match ON public.score_correction_history (match_id, corrected_at DESC);
CREATE INDEX idx_standings_tournament_rank ON public.standings (tournament_id, rank, points DESC);
CREATE INDEX idx_tournament_awards_tournament ON public.tournament_awards (tournament_id);
CREATE INDEX idx_admin_activity_logs_created ON public.admin_activity_logs (created_at DESC);
CREATE INDEX idx_storage_deletion_queue_pending ON public.storage_deletion_queue (status, retry_count)
  WHERE status IN ('pending', 'failed');

-- ==============================================================================
-- 3. SECURE HELPER FUNCTIONS & NON-RECURSIVE ADMIN ACCESS VERIFICATION
-- ==============================================================================

-- Non-recursive is_admin() function with restricted search_path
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

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;

-- Timestamp auto-update trigger function
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Automatic completed_at assignment trigger function
CREATE OR REPLACE FUNCTION public.handle_completed_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'completed' AND (OLD.status IS NULL OR OLD.status <> 'completed') THEN
    IF NEW.completed_at IS NULL THEN
      NEW.completed_at = now();
    END IF;
  ELSIF NEW.status <> 'completed' THEN
    NEW.completed_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- Automatic match scheduled_end_time calculation trigger function
CREATE OR REPLACE FUNCTION public.handle_match_scheduled_end_time()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.scheduled_time IS NOT NULL THEN
    NEW.scheduled_end_time := NEW.scheduled_time + (COALESCE(NEW.estimated_duration_minutes, 120) * interval '1 minute');
  ELSE
    NEW.scheduled_end_time := NULL;
  END IF;
  RETURN NEW;
END;
$$;

-- ==============================================================================
-- 4. CONCURRENCY-SAFE TRANSACTIONAL SCHEDULE VALIDATION & ADVISORY LOCKS
-- ==============================================================================

-- Derive consistent 64-bit advisory lock key from UUID
CREATE OR REPLACE FUNCTION public.uuid_to_advisory_key(p_id uuid)
RETURNS bigint
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT ('x' || substr(md5(p_id::text), 1, 16))::bit(64)::bigint;
$$;

-- Transactional function to schedule or reschedule a match with advisory locking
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
  -- 1. Security verification: caller must be active admin
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only active administrators can schedule matches.';
  END IF;

  SELECT full_name INTO v_admin_name FROM public.admin_profiles WHERE id = v_admin_id;

  -- 2. Input validation
  IF p_scheduled_time IS NULL THEN
    RAISE EXCEPTION 'Scheduled time cannot be null.';
  END IF;

  IF p_estimated_duration_minutes <= 0 THEN
    RAISE EXCEPTION 'Estimated duration must be positive.';
  END IF;

  v_scheduled_end_time := p_scheduled_time + (p_estimated_duration_minutes || ' minutes')::interval;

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

  -- Sort keys ascending to ensure consistent lock ordering across transactions
  SELECT array_agg(k ORDER BY k) INTO v_lock_keys
  FROM unnest(v_lock_keys) AS k;

  -- Acquire transaction-level advisory locks
  IF v_lock_keys IS NOT NULL THEN
    FOREACH v_key IN ARRAY v_lock_keys LOOP
      PERFORM pg_advisory_xact_lock(v_key);
    END LOOP;
  END IF;

  -- 4. Check for Venue conflicts against Matches
  IF p_venue_id IS NOT NULL THEN
    SELECT m.id, m.match_number, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE m.venue_id = p_venue_id
      AND (p_match_id IS NULL OR m.id <> p_match_id)
      AND m.status NOT IN ('completed', 'cancelled')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Venue conflict: Match #% in "%" is already scheduled at this venue during the selected time interval.',
        v_conflict_record.match_number, v_conflict_record.title;
    END IF;

    -- Check Venue conflicts against Events
    SELECT e.id, e.title INTO v_conflict_record
    FROM public.events e
    WHERE e.venue_id = p_venue_id
      AND e.status NOT IN ('completed', 'cancelled')
      AND tstzrange(e.start_time, e.end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Venue conflict: Event "%" is already scheduled at this venue during the selected time interval.',
        v_conflict_record.title;
    END IF;
  END IF;

  -- 5. Check Team A conflicts against other matches
  IF p_team_a_id IS NOT NULL THEN
    SELECT m.id, m.match_number, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE (m.team_a_id = p_team_a_id OR m.team_b_id = p_team_a_id)
      AND (p_match_id IS NULL OR m.id <> p_match_id)
      AND m.status NOT IN ('completed', 'cancelled')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Team A conflict: Team is already scheduled in Match #% of "%" during the selected time interval.',
        v_conflict_record.match_number, v_conflict_record.title;
    END IF;
  END IF;

  -- 6. Check Team B conflicts against other matches
  IF p_team_b_id IS NOT NULL THEN
    SELECT m.id, m.match_number, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE (m.team_a_id = p_team_b_id OR m.team_b_id = p_team_b_id)
      AND (p_match_id IS NULL OR m.id <> p_match_id)
      AND m.status NOT IN ('completed', 'cancelled')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_scheduled_time, v_scheduled_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Team B conflict: Team is already scheduled in Match #% of "%" during the selected time interval.',
        v_conflict_record.match_number, v_conflict_record.title;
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

-- Transactional function to schedule or reschedule a Community Event with advisory locking
CREATE OR REPLACE FUNCTION public.schedule_event_transactional(
  p_event_id uuid,
  p_title text,
  p_venue_id uuid,
  p_start_time timestamptz,
  p_end_time timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_lock_key bigint;
  v_conflict_record record;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: only active administrators can schedule events.';
  END IF;

  IF p_end_time <= p_start_time THEN
    RAISE EXCEPTION 'Event end time must be greater than start time.';
  END IF;

  IF p_venue_id IS NOT NULL THEN
    v_lock_key := public.uuid_to_advisory_key(p_venue_id);
    PERFORM pg_advisory_xact_lock(v_lock_key);

    -- Check conflicts against other events
    SELECT e.id, e.title INTO v_conflict_record
    FROM public.events e
    WHERE e.venue_id = p_venue_id
      AND (p_event_id IS NULL OR e.id <> p_event_id)
      AND e.status NOT IN ('completed', 'cancelled')
      AND tstzrange(e.start_time, e.end_time, '[)') && tstzrange(p_start_time, p_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Venue conflict: Event "%" is already scheduled at this venue during the selected time interval.',
        v_conflict_record.title;
    END IF;

    -- Check conflicts against matches
    SELECT m.id, m.match_number, t.title INTO v_conflict_record
    FROM public.matches m
    JOIN public.tournaments t ON t.id = m.tournament_id
    WHERE m.venue_id = p_venue_id
      AND m.status NOT IN ('completed', 'cancelled')
      AND m.scheduled_time IS NOT NULL
      AND tstzrange(m.scheduled_time, m.scheduled_end_time, '[)') && tstzrange(p_start_time, p_end_time, '[)')
    LIMIT 1;

    IF FOUND THEN
      RAISE EXCEPTION 'Venue conflict: Match #% of "%" is already scheduled at this venue during the selected time interval.',
        v_conflict_record.match_number, v_conflict_record.title;
    END IF;
  END IF;

  IF p_event_id IS NOT NULL THEN
    UPDATE public.events
    SET
      title = COALESCE(p_title, title),
      venue_id = p_venue_id,
      start_time = p_start_time,
      end_time = p_end_time,
      updated_at = now()
    WHERE id = p_event_id;
  ELSE
    INSERT INTO public.events (
      title,
      venue_id,
      venue_name,
      start_time,
      end_time,
      status,
      publication_status
    ) VALUES (
      COALESCE(p_title, 'New Community Event'),
      p_venue_id,
      COALESCE((SELECT name FROM public.venues WHERE id = p_venue_id), 'Magsaysay City Venue'),
      p_start_time,
      p_end_time,
      'upcoming',
      'draft'
    )
    RETURNING id INTO p_event_id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'success',
    'event_id', p_event_id,
    'start_time', p_start_time,
    'end_time', p_end_time,
    'venue_id', p_venue_id
  );
END;
$$;

-- Trigger to record schedule modifications when updated via standard UPDATE
CREATE OR REPLACE FUNCTION public.track_match_schedule_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF (OLD.scheduled_time IS DISTINCT FROM NEW.scheduled_time) OR (OLD.venue_id IS DISTINCT FROM NEW.venue_id) THEN
    INSERT INTO public.match_schedule_history (
      match_id,
      previous_scheduled_time,
      new_scheduled_time,
      previous_venue_id,
      new_venue_id,
      reason,
      changed_by
    ) VALUES (
      NEW.id,
      OLD.scheduled_time,
      NEW.scheduled_time,
      OLD.venue_id,
      NEW.venue_id,
      'Direct schedule modification',
      COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_match_schedule_history
  AFTER UPDATE OF scheduled_time, venue_id ON public.matches
  FOR EACH ROW
  EXECUTE FUNCTION public.track_match_schedule_history();

-- ==============================================================================
-- 5. AUTHENTICATION SECURITY, 15-ATTEMPT LOCKOUT & PEER-ADMIN UNLOCKING
-- ==============================================================================

-- Server-side RPC to record failed login attempts and enforce 30-minute lockout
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
    -- Return false to avoid revealing email existence
    RETURN false;
  END IF;

  -- 1. Check if the account was previously locked
  IF v_locked THEN
    -- If the 30-minute lockout has NOT expired yet:
    IF v_locked_until IS NOT NULL AND v_locked_until > now() THEN
      -- Attempts against an already locked account DO NOT extend the original lockout period
      RETURN true;
    ELSE
      -- 30-minute lockout HAS expired:
      -- Automatically clear expired lockout and reset counter to 1 for this new failed attempt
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

  -- 2. Account is not currently locked: increment attempts
  v_attempts := v_attempts + 1;

  IF v_attempts >= 15 THEN
    -- 15th consecutive failure triggers 30-minute automatic account lockout
    UPDATE public.admin_profiles
    SET
      failed_login_attempts = v_attempts,
      is_locked = true,
      locked_until = now() + INTERVAL '30 minutes',
      updated_at = now()
    WHERE id = v_user_id;

    -- Log security event in activity logs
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

    RETURN true; -- Account is now locked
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

-- Reset counter on successful authenticated login or expired lockout
CREATE OR REPLACE FUNCTION public.reset_failed_logins(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Resets counter on successful authenticated login.
  -- If account was previously locked but 30-minute period expired, clears is_locked and locked_until atomically.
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

-- Peer-administrator unlocking: rejects self-unlocking and requires active admin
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
  -- Verify caller is an active, non-locked admin
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Only active administrators can unlock accounts.';
  END IF;

  -- Reject self-unlocking
  IF v_caller_id = p_target_admin_id THEN
    RAISE EXCEPTION 'Security restriction: An administrator cannot unlock their own account.';
  END IF;

  -- Verify target account exists
  IF NOT EXISTS (SELECT 1 FROM public.admin_profiles WHERE id = p_target_admin_id) THEN
    RAISE EXCEPTION 'Target administrator account does not exist.';
  END IF;

  SELECT full_name INTO v_caller_name FROM public.admin_profiles WHERE id = v_caller_id;

  -- Unlock, clear lockout expiration timestamp, and reset attempt counter
  UPDATE public.admin_profiles
  SET
    is_locked = false,
    locked_until = NULL,
    failed_login_attempts = 0,
    updated_at = now()
  WHERE id = p_target_admin_id;

  -- Log action in Admin Activity Log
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

-- Prevent direct client updates from modifying sensitive administrator security fields
CREATE OR REPLACE FUNCTION public.protect_admin_profile_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Prevent privilege escalation and self-unlocking via direct client UPDATE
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

CREATE TRIGGER trg_protect_admin_profile_fields
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_admin_profile_fields();

-- Supabase GoTrue Auth Hook: Enforce lockout at token generation boundary (Supported on Free Tier)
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

  -- Securely reject missing or invalid administrator profiles
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Access denied: Administrator profile not found.',
        'http_code', 403
      )
    );
  END IF;

  -- 1. Check account lockout: Reject if currently locked and 30-minute period has not expired
  IF v_profile.is_locked AND (v_profile.locked_until IS NULL OR v_profile.locked_until > now()) THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Access denied: Account is locked due to 15 consecutive failed password attempts. The account unlocks automatically 30 minutes after lockout, or contact a peer administrator.',
        'http_code', 423
      )
    );
  END IF;

  -- 2. Reject deactivated accounts
  IF NOT v_profile.is_active THEN
    RETURN jsonb_build_object(
      'error', jsonb_build_object(
        'message', 'Access denied: Account is deactivated.',
        'http_code', 403
      )
    );
  END IF;

  -- 3. If 30-minute lockout has expired, automatically clear the expired lockout status
  IF v_profile.is_locked AND v_profile.locked_until IS NOT NULL AND v_profile.locked_until <= now() THEN
    UPDATE public.admin_profiles
    SET
      is_locked = false,
      locked_until = NULL,
      failed_login_attempts = 0,
      updated_at = now()
    WHERE id = v_user_id;
  END IF;

  -- Inject verified role into JWT claims
  RETURN jsonb_set(event, '{claims,user_role}', to_jsonb(COALESCE(v_profile.role, 'admin')));
END;
$$;

-- Grant execution to GoTrue auth admin daemon
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(jsonb) TO supabase_auth_admin;
GRANT SELECT ON public.admin_profiles TO supabase_auth_admin;
REVOKE ALL ON FUNCTION public.custom_access_token_hook(jsonb) FROM PUBLIC;

-- Supabase GoTrue Auth Hook: Intercept password verification attempts directly in GoTrue engine
-- Ensures direct GoTrue authentication requests cannot bypass failed-login tracking or 15-attempt lockout
CREATE OR REPLACE FUNCTION public.password_verification_attempt_hook(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid;
  v_is_valid boolean;
  v_profile record;
  v_attempts integer;
BEGIN
  v_user_id := (event->>'user_id')::uuid;
  v_is_valid := (event->>'valid')::boolean;

  SELECT is_active, is_locked, failed_login_attempts
  INTO v_profile
  FROM public.admin_profiles
  WHERE id = v_user_id;

  -- If not an admin profile, allow standard GoTrue flow
  IF NOT FOUND THEN
    RETURN jsonb_build_object('decision', 'continue');
  END IF;

  -- 1. If account is locked, immediately reject the attempt
  IF v_profile.is_locked THEN
    RETURN jsonb_build_object(
      'decision', 'reject',
      'message', 'Account is locked due to 15 consecutive failed password attempts. Contact a peer administrator to unlock.'
    );
  END IF;

  IF NOT v_profile.is_active THEN
    RETURN jsonb_build_object(
      'decision', 'reject',
      'message', 'Account has been deactivated.'
    );
  END IF;

  -- 2. If password verification failed, atomically increment failed attempts
  IF NOT v_is_valid THEN
    UPDATE public.admin_profiles
    SET
      failed_login_attempts = failed_login_attempts + 1,
      is_locked = (failed_login_attempts + 1 >= 15),
      updated_at = now()
    WHERE id = v_user_id
    RETURNING failed_login_attempts, is_locked INTO v_attempts, v_profile.is_locked;

    IF v_profile.is_locked THEN
      INSERT INTO public.admin_activity_logs (
        admin_id,
        admin_name,
        action,
        affected_record_type,
        affected_record_id,
        updated_values
      ) VALUES (
        v_user_id,
        'System Security',
        'ACCOUNT_LOCKED_15_FAILED_ATTEMPTS',
        'admin_profiles',
        v_user_id,
        jsonb_build_object('failed_login_attempts', v_attempts, 'locked_at', now(), 'trigger', 'password_verification_attempt_hook')
      );

      RETURN jsonb_build_object(
        'decision', 'reject',
        'message', 'Account is now locked after 15 consecutive failed attempts. Contact a peer administrator to unlock.'
      );
    END IF;

    RETURN jsonb_build_object('decision', 'continue');
  END IF;

  -- 3. If password verification succeeded, reset failed attempts
  UPDATE public.admin_profiles
  SET
    failed_login_attempts = 0,
    updated_at = now()
  WHERE id = v_user_id;

  RETURN jsonb_build_object('decision', 'continue');
END;
$$;

GRANT EXECUTE ON FUNCTION public.password_verification_attempt_hook(jsonb) TO supabase_auth_admin;
REVOKE ALL ON FUNCTION public.password_verification_attempt_hook(jsonb) FROM PUBLIC;

-- ==============================================================================
-- 6. 25-DAY RETENTION, QUEUED STORAGE PURGING & PERMISSION RESTRICTIONS
-- ==============================================================================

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

-- Restrict execution to service_role and superuser only
REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;

-- ==============================================================================
-- 7. AUDIT TRIGGERS & UPDATED_AT TRIGGERS
-- ==============================================================================

CREATE TRIGGER trg_admin_profiles_updated_at BEFORE UPDATE ON public.admin_profiles FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_venues_updated_at BEFORE UPDATE ON public.venues FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_events_updated_at BEFORE UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_tournaments_updated_at BEFORE UPDATE ON public.tournaments FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_teams_updated_at BEFORE UPDATE ON public.teams FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_matches_updated_at BEFORE UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_match_games_updated_at BEFORE UPDATE ON public.match_games FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER trg_standings_updated_at BEFORE UPDATE ON public.standings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER trg_events_completed_at BEFORE INSERT OR UPDATE ON public.events FOR EACH ROW EXECUTE FUNCTION public.handle_completed_at();
CREATE TRIGGER trg_tournaments_completed_at BEFORE INSERT OR UPDATE ON public.tournaments FOR EACH ROW EXECUTE FUNCTION public.handle_completed_at();
CREATE TRIGGER trg_matches_completed_at BEFORE INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.handle_completed_at();
CREATE TRIGGER trg_matches_scheduled_end_time BEFORE INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.handle_match_scheduled_end_time();

-- Safeguard: Prevent accidental or unauthorized deletion of completed permanent tournaments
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

CREATE TRIGGER trg_prevent_completed_tournament_deletion
  BEFORE DELETE ON public.tournaments
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_completed_tournament_deletion();

-- ==============================================================================
-- 8. ROW LEVEL SECURITY (RLS) POLICIES FOR ALL 13 TABLES
-- ==============================================================================

-- Enable RLS across all 13 tables (12 application tables + 1 supporting deletion queue)
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_schedule_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.score_correction_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.standings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tournament_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.storage_deletion_queue ENABLE ROW LEVEL SECURITY;

-- 1. admin_profiles (Strictly restricted to active administrators)
CREATE POLICY "Admins can view admin profiles"
  ON public.admin_profiles FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can update their own profile"
  ON public.admin_profiles FOR UPDATE
  TO authenticated
  USING (public.is_admin() AND id = auth.uid())
  WITH CHECK (public.is_admin() AND id = auth.uid());

CREATE POLICY "Admins can insert new admin profiles"
  ON public.admin_profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can delete peer admin profiles"
  ON public.admin_profiles FOR DELETE
  TO authenticated
  USING (public.is_admin() AND id <> auth.uid());

-- 2. venues (Public SELECT, Admin ALL)
CREATE POLICY "Public can view venues"
  ON public.venues FOR SELECT
  USING (true);

CREATE POLICY "Admins have full access to venues"
  ON public.venues FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. events (Public SELECT published only, Admin ALL)
CREATE POLICY "Public can view published events"
  ON public.events FOR SELECT
  USING (publication_status = 'published');

CREATE POLICY "Admins have full access to events"
  ON public.events FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 4. tournaments (Public SELECT published only, Admin ALL)
CREATE POLICY "Public can view published tournaments"
  ON public.tournaments FOR SELECT
  USING (publication_status = 'published');

CREATE POLICY "Admins have full access to tournaments"
  ON public.tournaments FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 5. teams (Public SELECT only if parent tournament is published, Admin ALL)
CREATE POLICY "Public can view teams for published tournaments"
  ON public.teams FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = teams.tournament_id AND t.publication_status = 'published'
    )
  );

CREATE POLICY "Admins have full access to teams"
  ON public.teams FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 6. matches (Public SELECT only if match is published AND tournament is published, Admin ALL)
CREATE POLICY "Public can view published matches in published tournaments"
  ON public.matches FOR SELECT
  USING (
    publication_status = 'published' AND
    EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = matches.tournament_id AND t.publication_status = 'published'
    )
  );

CREATE POLICY "Admins have full access to matches"
  ON public.matches FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 7. match_schedule_history (No public access; Admin SELECT and INSERT only)
CREATE POLICY "Admins can view match schedule history"
  ON public.match_schedule_history FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert match schedule history"
  ON public.match_schedule_history FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- 8. match_games (Public SELECT only if parent match & tournament are published, Admin ALL)
CREATE POLICY "Public can view games for published matches"
  ON public.match_games FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.tournaments t ON t.id = m.tournament_id
      WHERE m.id = match_games.match_id
        AND m.publication_status = 'published'
        AND t.publication_status = 'published'
    )
  );

CREATE POLICY "Admins have full access to match games"
  ON public.match_games FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 9. score_correction_history (No public access; Admin SELECT and INSERT only)
CREATE POLICY "Admins can view score correction history"
  ON public.score_correction_history FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert score correction history"
  ON public.score_correction_history FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- 10. standings (Public SELECT only if parent tournament is published, Admin ALL)
CREATE POLICY "Public can view standings for published tournaments"
  ON public.standings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = standings.tournament_id AND t.publication_status = 'published'
    )
  );

CREATE POLICY "Admins have full access to standings"
  ON public.standings FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 11. tournament_awards (Public SELECT only if parent tournament is published, Admin ALL)
CREATE POLICY "Public can view awards for published tournaments"
  ON public.tournament_awards FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.tournaments t
      WHERE t.id = tournament_awards.tournament_id AND t.publication_status = 'published'
    )
  );

CREATE POLICY "Admins have full access to tournament awards"
  ON public.tournament_awards FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 12. admin_activity_logs (No public access; Admin SELECT and INSERT only)
CREATE POLICY "Admins can view admin activity logs"
  ON public.admin_activity_logs FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE POLICY "Admins can insert admin activity logs"
  ON public.admin_activity_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- 13. storage_deletion_queue (No public access; service_role access only)
CREATE POLICY "Service role has full access to storage deletion queue"
  ON public.storage_deletion_queue FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ==============================================================================
-- 9. POSTGRESQL ROLE GRANTS & ACCESS MINIMIZATION
-- ==============================================================================

-- Revoke default public schema permissions
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;

-- Grant selective permissions to anon (public unauthenticated visitors)
GRANT USAGE ON SCHEMA public TO anon;
GRANT SELECT ON public.venues TO anon;
GRANT SELECT ON public.events TO anon;
GRANT SELECT ON public.tournaments TO anon;
GRANT SELECT ON public.teams TO anon;
GRANT SELECT ON public.matches TO anon;
GRANT SELECT ON public.match_games TO anon;
GRANT SELECT ON public.standings TO anon;
GRANT SELECT ON public.tournament_awards TO anon;

-- Grant full operational permissions to authenticated (subject to RLS)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Service role has unrestricted administrative access for background workers and cleanup
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;

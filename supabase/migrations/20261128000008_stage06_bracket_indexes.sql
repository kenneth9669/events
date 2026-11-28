-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261128000008_stage06_bracket_indexes.sql
-- Description: Stage 06 Elimination Brackets & Match Progression Indexes:
--   1. Composite index on public.matches for fast bracket tree retrieval by tournament,
--      bracket type, round number, and match number.
--   2. Partial unique index on (tournament_id, bracket_node_id) to prevent duplicate
--      bracket nodes within a tournament.
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_matches_bracket_tree_lookup
ON public.matches (tournament_id, bracket_type, round_number, match_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_tournament_node_unique
ON public.matches (tournament_id, bracket_node_id)
WHERE bracket_node_id IS NOT NULL;

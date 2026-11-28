-- ==============================================================================
-- Magsaysay City - Events & Tournament Management System
-- Migration: 20261128000007_stage05_retention_role_membership_hardening.sql
-- Description: Stage 05.2.2 Retention Role Membership Hardening:
--   1. Revoke unnecessary retention worker role membership from postgres:
--      - Removes explicit role grant (REVOKE magsaysay_retention_worker FROM postgres).
--      - Eliminates role membership granted during initial migration function ownership setup.
--   2. Explicitly reaffirm role isolation:
--      - Confirms magsaysay_retention_worker remains NOLOGIN and NOINHERIT.
--      - Confirms function ownership of cleanup_expired_records_25_days() remains assigned
--        to magsaysay_retention_worker.
--      - Reaffirms revocation of magsaysay_retention_worker from PUBLIC, anon, and authenticated.
--      - Reaffirms revocation of EXECUTE on cleanup_expired_records_25_days() from PUBLIC, anon, authenticated.
--      - Preserves SECURITY DEFINER execution and SECURITY INVOKER deletion triggers.
--      - Preserves 25-day municipal cutoff, search_path = '', and storage queue insertion.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. REVOKE RETENTION WORKER ROLE MEMBERSHIP FROM POSTGRES
-- ------------------------------------------------------------------------------

-- Remove explicit membership granted to postgres during migration 6 ownership assignment
REVOKE magsaysay_retention_worker FROM postgres;

-- Reaffirm revocation from public and application roles
REVOKE magsaysay_retention_worker FROM PUBLIC;
REVOKE magsaysay_retention_worker FROM anon;
REVOKE magsaysay_retention_worker FROM authenticated;

-- Ensure role attributes remain strictly NOLOGIN and NOINHERIT
ALTER ROLE magsaysay_retention_worker WITH NOLOGIN NOINHERIT;

-- ------------------------------------------------------------------------------
-- 2. RECONFIRM FUNCTION OWNERSHIP & EXECUTE PRIVILEGES
-- ------------------------------------------------------------------------------

-- Reaffirm that cleanup_expired_records_25_days is owned by magsaysay_retention_worker
ALTER FUNCTION public.cleanup_expired_records_25_days() OWNER TO magsaysay_retention_worker;

-- Reaffirm EXECUTE permissions: service_role only (revoked from PUBLIC, anon, authenticated)
REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;

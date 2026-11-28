# MAGSAYSAY CITY EVENTS & TOURNAMENT MANAGEMENT SYSTEM
## 25-DAY RETENTION & STORAGE CLEANUP PRODUCTION SCHEDULING SPECIFICATION

**Document Version:** 1.0.0
**Target:** 25-Day Retention Automated Lifecycle
**Functions:** `cleanup-25-days`, `storage-queue-worker`
**Database Procedure:** `public.cleanup_expired_records_25_days()`

---

### 1. OVERVIEW & RESPONSIBILITY MATRIX

| Component | Responsibility | Current Implementation State | Production Scheduling Location |
| :--- | :--- | :--- | :--- |
| **`public.cleanup_expired_records_25_days()`** | Database stored procedure. Purges completed events, sports tournaments, esports tournaments, and dependent records (teams, matches, games, standings, awards) where `completed_at <= now() - interval '25 days'`. Stages poster and logo files into `public.storage_deletion_queue`. | `[IMPLEMENTED]` in Migration `20261128000004` | Invoked by Edge Function `cleanup-25-days` |
| **`cleanup-25-days` Edge Function** | Deno Edge Function. Verifies `service_role` authorization header, executes database procedure via RPC, and returns execution metrics. | `[IMPLEMENTED]` in `supabase/functions/cleanup-25-days/` | Hosted Supabase Scheduled Functions or External HTTP Cron |
| **`storage-queue-worker` Edge Function** | Deno Edge Function. Claims batches of up to 50 queued files with optimistic concurrency locking, purges files from Supabase Storage buckets (`event-posters`, `team-logos`), and manages retry counts. | `[IMPLEMENTED]` in `supabase/functions/storage-queue-worker/` | Hosted Supabase Scheduled Functions or External HTTP Cron |

---

### 2. RECURRING SCHEDULE & RATIONALE

#### Schedule 1: `cleanup-25-days`
- **Recommended Cadence:** **Daily at 03:00 UTC** (`0 3 * * *`).
- **Rationale:**
  1. The retention boundary is 25 full days (600 hours). A daily run at low-traffic hours (03:00 UTC / 11:00 AM PHT) is optimal for batch database deletions.
  2. Free plan resource efficiency: Running once every 24 hours consumes only ~30 Edge Function invocations per month out of the 500,000 monthly Free Plan quota ($< 0.01\%$).
  3. Safe repeat execution: If executed multiple times on the same day, `completed_at <= clock_timestamp() - interval '25 days'` naturally evaluates to zero additional records, causing zero unintended deletions.

#### Schedule 2: `storage-queue-worker`
- **Recommended Cadence:** **Daily at 03:30 UTC** (`30 3 * * *`) and **Hourly** if retry backlog exists (`0 * * * *`).
- **Rationale:**
  1. Offsetting 30 minutes after `cleanup-25-days` ensures that all storage deletion queue entries staged by the database cleanup are populated before the worker runs.
  2. Batch limit: The worker processes up to 50 files per run with exponential retry tracking (`retry_count < 5`).
  3. Concurrency & repeat safety: Uses optimistic status checking (`UPDATE ... WHERE status IN ('pending', 'failed')`) so concurrent or consecutive invocations cannot duplicate file deletions.

---

### 3. HOSTED CONFIGURATION STEPS (REQUIRING OWNER ACTION)

Because Supabase Free tier CLI does not support automated background daemons without external triggers, the owner must configure the recurring schedule using one of the two supported production patterns below.

#### Option A: Supabase Dashboard Scheduled Functions (Recommended)
1. Open the **Supabase Dashboard** for the project.
2. Navigate to **Edge Functions** in the left sidebar navigation.
3. Locate `cleanup-25-days` and click **Details** $\to$ **Schedules**.
4. Set the Cron Expression:
   ```text
   0 3 * * *
   ```
   (Executes every day at 03:00 UTC).
5. Locate `storage-queue-worker` and click **Details** $\to$ **Schedules**.
6. Set the Cron Expression:
   ```text
   30 3 * * *
   ```
   (Executes every day at 03:30 UTC).

#### Option B: External Cron Service (GitHub Actions / Cloudflare Workers / UptimeRobot / Cron-Job.org)
If Dashboard cron is unavailable on the project tier:
1. Configure a secure scheduled job in GitHub Actions or an external HTTP cron provider.
2. Make an authenticated `POST` request to the Edge Function endpoint:
   - URL: `https://<PROJECT-REF>.supabase.co/functions/v1/cleanup-25-days`
   - Headers:
     ```http
     Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>
     Content-Type: application/json
     ```
3. Follow the same procedure for `https://<PROJECT-REF>.supabase.co/functions/v1/storage-queue-worker`.
4. Store `SUPABASE_SERVICE_ROLE_KEY` exclusively as a masked repository/organization secret (`SECRET_KEY`), never in plaintext code.

---

### 4. SECURE INVOCATION, CONCURRENCY & RETRY BEHAVIOR

1. **Service Role Authentication:**
   Both Edge Functions inspect the `Authorization` header against `Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")`. Calls with missing, invalid, or public `anon` tokens receive an immediate `HTTP 401 Unauthorized`.
2. **Database Execution Privileges:**
   `public.cleanup_expired_records_25_days()` has `REVOKE ALL FROM PUBLIC, anon, authenticated; GRANT EXECUTE TO service_role;`. It cannot be executed directly by public users or standard administrators through PostgREST.
3. **Queue Optimistic Concurrency:**
   `storage-queue-worker` updates items to `'processing'` conditionally (`.in("status", ["pending", "failed"])`). If two workers execute simultaneously, they will not double-process the same queue items.
4. **Retry & Backoff:**
   Failed storage deletions increment `retry_count` and log the exact `error_message`. Once `retry_count` reaches 5, the item stops retrying and remains flagged as `status: 'failed'` for audit inspection.

---

### 5. CONTROLLED MANUAL TESTING PROCEDURE (WITHOUT HOSTED DEPENDENCIES)

To manually test and observe the retention cleanup without waiting for the automated cron schedule:

#### Manual Test 1: Invoke Database Procedure via Service Client
From an administrative script or Supabase SQL Editor:
```sql
-- Execute cleanup procedure as service_role
SELECT public.cleanup_expired_records_25_days();
```
Expected output:
```json
{
  "status": "success",
  "deleted_events_count": 0,
  "deleted_tournaments_count": 0,
  "deleted_teams_count": 0,
  "deleted_matches_count": 0,
  "deleted_games_count": 0,
  "deleted_standings_count": 0,
  "deleted_awards_count": 0,
  "deleted_activity_logs_count": 0,
  "queued_event_posters_count": 0,
  "queued_team_logos_count": 0
}
```

#### Manual Test 2: Invoke Edge Functions via cURL
```bash
# Test cleanup-25-days
curl -X POST "https://<PROJECT-REF>.supabase.co/functions/v1/cleanup-25-days" \
  -H "Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>" \
  -H "Content-Type: application/json"

# Test storage-queue-worker
curl -X POST "https://<PROJECT-REF>.supabase.co/functions/v1/storage-queue-worker" \
  -H "Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>" \
  -H "Content-Type: application/json"
```

---

### 6. POSTGRESQL VALIDATION STATUS & OUTSTANDING VALIDATION SUITE

As disclosed, the local Windows workstation does not run a Docker daemon or local `psql` server. The migrations and triggers have been validated using migration syntax parsers, schema regex audits, and controllable in-memory clock simulations.

**Outstanding Live PostgreSQL Validation Gates (To be executed upon Owner deployment authorization):**
1. **Apply Migrations:** Apply `20261127000001`, `20261127000002`, `20261127000003`, and `20261128000004` to an isolated scratch project using `npx supabase db push`.
2. **Seed Data:**
   - Seed Event A (`completed_at = now() - interval '26 days'`, with poster path).
   - Seed Event B (`completed_at = now() - interval '10 days'`).
   - Seed Event C (`status = 'ongoing'`).
   - Seed Tournament A (`completed_at = now() - interval '26 days'`, with teams, matches, games, standings, awards, and logo paths).
   - Seed Tournament B (`completed_at = now() - interval '10 days'`).
   - Seed Tournament C (`status = 'ongoing'`).
3. **Execute `cleanup_expired_records_25_days()`:**
   - Verify Event A and Tournament A (and all child records) are deleted.
   - Verify Event B, Event C, Tournament B, and Tournament C remain intact.
   - Verify `public.storage_deletion_queue` receives Event A's poster and Tournament A's logos.
4. **Execute `storage-queue-worker`:**
   - Verify Storage objects are removed from test buckets and queue rows update to `status: 'completed'`.

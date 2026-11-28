# Changelog

All notable changes to the Magsaysay Events & Tournament Management System are documented here.

## [UI-First Redesign & Calendar Logos] - 2026-11-29 — Calm Civic UI Redesign & Calendar Logo Improvement

### Added & Resolved
- **Calm, Welcoming Civic Design System:**
  - Modernized color tokens in `src/index.css` using balanced, approachable slate and navy tones (`#FAFAFA` light canvas, `#090D16` dark canvas, `#0F172A` / `#F8FAFC` primary text) eliminating harsh contrast and abrasive borders.
  - Refined category accent tokens for Community Events (civic blue), Sports Tournaments (emerald forest), and Esports (friendly violet).
  - Established standardized spacing scale (`2xs` 4px through `2xl` 48px) and rounded tokens across all UI components (`Card`, `Button`, `Input`, `Select`, `Badge`, `Table`, `Dialog`, `Drawer`).
  - Comfortable touch targets (`min-h-[38px]` to `min-h-[44px]`) and soft interactive focus rings across all buttons, dropdowns, and input fields.
- **Calendar Visual Experience & Item Logos:**
  - Replaced text-heavy calendar month cells with interactive `CalendarItemLogo` tokens displaying actual event/tournament artwork or distinct fallback category emblems with uppercase initials.
  - Sized and aligned logos with wrapping layout; multi-item days (>3 items) display a compact overflow indicator (`+N`) preventing excessive cell height.
  - Added accessible tooltips (`role="img"`, `aria-label`, `title`) so items are clearly identifiable without relying solely on color.
- **Interactive Date Selection & Scheduled Activities Panel:**
  - Clicking any calendar date cell highlights the selected date and renders a clear list of scheduled activities directly below the calendar in Month and Week views.
  - Shows activity logo, title, category badge, schedule time, venue with pin, status pill, and details trigger.
  - Includes friendly civic empty state when no activities are scheduled on the selected date.
  - Integrated with Month, Week, and Day views with synchronized state.
- **Automated Verification:**
  - Automated Calendar Logo & UI test suite (`test/calendar-logo-and-ui-verify.mjs`): 8/8 tests passed (100%), verified 31 logo tokens, date selection, month/week/day views, dark mode, and 375px/320px zero-overflow.
  - Comprehensive 14-viewport test suite (`test/responsive-viewport-validation.mjs`): 336/336 layout checks passed (100% across all 14 viewports: 320px to 1920px).
  - TypeScript compilation: 0 errors (`npx tsc -b`).
  - Production build: built cleanly (`npm run build`).

## [Homepage Unified Search & Tournament Fix] - 2026-11-29 — Public Homepage Tournament Search Fix

### Added & Resolved
- **Homepage Unified Search Engine (`searchPublicPortal`):**
  - Resolved root cause where the public homepage search bar previously called `onNavigateTab('events', query)`, redirecting exclusively to community events and excluding all tournament championships.
  - Implemented `searchPublicPortal()` in `src/lib/public-portal-service.ts` providing unified, cross-domain searching across all published community events and tournaments simultaneously.
  - Searches comprehensive tournament fields: tournament title, sport/esport discipline, discipline category (`sports` / `esports`), format (`single_elimination`, `double_elimination`, `round_robin`, `league`), venue name, venue address, rules/descriptions, participating team names & organizations, and champion/runner-up names.
  - Preserved full event-search capabilities across event title, description, category, and venue.
- **Interactive Homepage Search Results Interface (`src/components/public/PublicHome.tsx`):**
  - Integrated interactive search results section displayed directly on the homepage below the hero banner when a search query is active.
  - Clear item identification with distinctive visual badges (`COMMUNITY EVENT` [Teal], `SPORTS TOURNAMENT` [Amber], `ESPORTS TOURNAMENT` [Purple]), schedule dates, venue location, and click-to-view details modal handlers.
  - Interactive category filter tabs on active searches: `All Results (X)`, `Events (X)`, `Traditional Sports (X)`, and `Esports (X)` with real-time reactive counts.
  - Friendly empty state when no activities match, with search tips and single-click "Clear Search" or directory browse shortcuts.
  - Input field clear button (`X`) and mobile/desktop responsive design verified with zero horizontal overflow.
- **Automated Verification:**
  - Automated Chrome DevTools Protocol test suite (`test/homepage-tournament-search-test.mjs`): 9/9 test cases passed (100%).
  - Full responsive 14-viewport test suite (`test/responsive-viewport-validation.mjs`): 336/336 checks passed (100%).
  - TypeScript strict compilation: 0 errors (`npx tsc -b`).
  - Production build: Clean build (`npm run build`).

## [Responsive Design & Vercel Production Redeployment] - 2026-11-29 — Full Responsive Optimization & Production Redeployment

### Added & Resolved
- **Full Responsive Viewport Optimization (Zero-Overflow Architecture):**
  - Enhanced all public-facing views and administrative workspace interfaces to adapt naturally to all device form factors:
    - Target Viewports Tested & Verified: 320px, 360px, 375px, 390px, 430px, 600px, 768px, 820px, 1024px, 1280px, 1366px, 1440px, 1600px, and 1920px.
    - Verified 100% zero horizontal overflow (`scrollWidth <= innerWidth`) across all 14 viewports in both Light and Dark themes (336/336 layout checks passed).
  - **Navigation & Shell Adaptations:**
    - `PublicHeader.tsx`: Implemented mobile-responsive padding (`px-3 sm:px-6`), logo subtitle conditional hiding on small screens (`hideSubtitleOnMobile`), and hamburger menu drawer.
    - `AdminLayoutShell.tsx`: Responsive mobile top bar (`px-3 sm:px-4`), backdrop-blur drawer overlay (`w-[240px] max-w-[80vw]`), and sticky 230px desktop sidebar.
    - `PublicFooter.tsx`: Flexible multi-line wrapping (`flex-wrap justify-center sm:justify-end`) preventing small-device horizontal overflow.
  - **Public Views & Unified Calendar:**
    - `UnifiedPublicCalendar.tsx`: Added contained horizontal scrolling (`overflow-x-auto w-full min-w-[620px]`) for Month and (`min-w-[700px]`) Week views, preventing full-window scroll spills on smartphones.
    - `PublicTournamentsDirectory.tsx`: Refactored filter controls with `flex flex-col lg:flex-row` and `flex-wrap` dropdown groupings, eliminating tablet-width layout breakage.
    - `PublicHome.tsx`: Fully responsive hero banner, 2-column mobile KPI cards (`grid-cols-2 lg:grid-cols-4`), and stacked tournament cards.
  - **Administrative Tables & Modals:**
    - Added container-level horizontal scrolling (`overflow-x-auto w-full`) and calibrated column minimum widths (`min-w-[640px]..[760px]`) across `EventsManager`, `TournamentsManager`, `MatchScheduleManager`, `TeamsManager`, `ReportsManager`, and `AdminSecurityManager`.
    - Modal dialogs (`Dialog.tsx`, bracket modals, printable sheets) constrained with responsive padding and max-height scrolling (`max-h-[88vh] overflow-y-auto`).
- **Vercel Production Deployment Configuration:**
  - Created root `vercel.json` with SPA catch-all rewrites: `{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }` for clean deep linking and client-side routing on Vercel.
  - Updated `App.tsx` with dual routing (supporting both URL pathnames like `/calendar` or `/admin/schedules` and hash routes) with `popstate` and `hashchange` listeners.
- **Admin Provisioning RPC Fix (`20261129000012_fix_gateway_provision_admin_id.sql`):**
  - Resolved `null value in column "id" of relation "admin_profiles" violates not-null constraint` by setting `DEFAULT gen_random_uuid()` on `admin_profiles.id` and updating `gateway_provision_admin` to generate a random UUID on new administrator insertion.
- **Option 4C Authentication Edge Functions Deployed:**
  - Deployed all 6 authentication functions (`admin-login`, `admin-logout`, `admin-refresh`, `admin-unlock`, `auth-failed-login`, `admin-provision`) to Supabase.
  - Configured `JWT_PRIVATE_KEY_PEM` ECDSA P-256 key secret.
- **Automated Verification:**
  - Automated CDP responsive test suite (`test/responsive-viewport-validation.mjs`): 336/336 tests passed (100%).
  - Admin provisioning ID regression test suite (`test/admin-provisioning-id-regression.mjs`): 5/5 passed.
  - TypeScript strict check (`npx tsc -b`): 0 errors.
  - Production build (`npm run build`): Completed in 2.41s.

## [Supabase Production Database Deployment] - 2026-11-29 — Production Database Migration Deployment

### Added & Resolved
- **Full Production Database Migration Deployment:**
  - Deployed all 11 sequential SQL migrations to the linked remote Supabase production project `tmpawrkiowvnoyyhptfv` (`kenneth9669's Project`) using `npx supabase db push --remote`.
  - Verified remote migration status via `npx supabase migration list --remote`: 11/11 migrations verified applied.
  - Verified remote database schema via `npx supabase inspect db table-stats --remote`: 17 relations established across `public` and `auth_private`.
- **PostgreSQL Immutability Error Resolution (SQLSTATE 42P17):**
  - Resolved `ERROR: generation expression is not immutable (SQLSTATE 42P17)` in `supabase/migrations/20261127000001_stage01_initial_schema.sql` on `public.matches.scheduled_end_time`.
  - Replaced the non-immutable `GENERATED ALWAYS AS ... STORED` column with standard nullable `timestamptz`.
  - Implemented `handle_match_scheduled_end_time()` trigger function with `SECURITY INVOKER` and attached `trg_matches_scheduled_end_time` before insert or update on `public.matches`.
  - Validated edge cases: duration calculation, default 120-minute fallback on omitted duration, explicit NULL `SQLSTATE 23502` constraint enforcement, application override prevention, and Asia/Manila (UTC+8) timezone arithmetic.
- **PL/pgSQL Block Syntax Correction:**
  - Fixed syntax error in `supabase/migrations/20261128000005_stage05_remediation.sql` where `BEGIN ... EXCEPTION` block closed with `END IF;` instead of `END;`.
- **PostgreSQL Role & Schema Privileges Corrections:**
  - Fixed role revocation syntax in `20261128000006_stage05_retention_hardening.sql` and `20261128000007_stage05_retention_role_membership_hardening.sql`: removed invalid `REVOKE role FROM PUBLIC` (PUBLIC is not a catalog role).
  - Granted `USAGE, CREATE ON SCHEMA public` to `magsaysay_retention_worker` to permit function ownership assignment (`ALTER FUNCTION ... OWNER TO`) under PostgreSQL schema privilege rules.
- **Verification & Consistency:**
  - `test/migration-consistency.mjs`: 0 conflicts, 100% idempotent order.
  - `test/scheduled-end-time-trigger.mjs`: 11/11 assertions passed.
  - TypeScript strict compilation: 0 errors (`npx tsc -b`).
  - Production build: Succeeded cleanly (`npm run build`).

## [Stage 13 Final Polish, Production Verification & Launch Readiness] - 2026-11-28 — Milestone Verification & Launch Readiness

### Verified & Reconciled
- **Full Project Regression Verification:**
  - Executed complete test inventory of 21 test suites covering authentication, admin dashboard, community events, tournament brackets, conflict-free scheduling, series scoring, standings, public portal, reports export, retention safeguards, and mistake deletion.
  - 100% pass rate achieved with 0 failures across all regression suites.
- **Code Quality Gates:**
  - TypeScript strict compilation passed with 0 errors (`npx tsc -b`).
  - Production build executed successfully via `npm run build` (`tsc -b && vite build`) in 3.90s with zero errors.
  - Verified package.json scripts: linting is not configured, and standard build scripts execute cleanly.
- **Resolution of All Five Previously Deferred Issues:**
  - *Team Directory & Admin Security Navigation:* Confirmed RESOLVED. Both paths (`/admin/teams` and `/admin/security`) route to `<TeamsManager />` and `<AdminSecurityManager />` respectively.
  - *Viewport Fitting at 100% Zoom:* Confirmed RESOLVED. Headless Chrome CDP verified at 1366x768 with `scrollWidth` (1329px) < `innerWidth` (1344px) and zero horizontal overflow across Events, Tournaments, and Match Schedules.
  - *Score-Entry Button Functionality:* Confirmed RESOLVED. Score button opens `RecordMatchResultModal.tsx` for scheduled matches, validates Best-of-N series, updates brackets/standings, and records audit trail.
  - *Match Schedules Match Sheet Printing:* Confirmed RESOLVED. Printer button generates `PrintableMatchSheet.tsx` for selected fixture only, with a visible, high-contrast `Close (X)` button (and Esc key support) hidden from print output (`print:hidden`).
  - *Manually Typed Venue Fields:* Confirmed RESOLVED. Free text inputs across all modals with zero datalists or predefined dropdown suggestions; auto-links existing venues or creates new venue records via `getOrCreateVenue()`.
- **Accepted Milestone Preservation:**
  - Stage 10 (Public Portal & Unified Calendar), Stage 11 (Reports & Analytics), and Stage 12 (Retention Safeguards & Mistake Deletion) preserved intact with their documented limitations.
- **Production Deployment Readiness:**
  - Finalized Deployment Checklist detailing source control initialization, hosted Supabase provisioning, migration sequence execution, role verification, and server-side retention cron scheduling prerequisites.

## [Stage 13 Reconciliations & Light-Mode Polish] - 2026-11-28 — Reconciled Files, Manual Bracket Choice & Typed Venue Entry

### Added & Reconciled
- **Three-File Save Reconciliation:**
  - Safely reloaded on-disk contents of `TournamentFormModal.tsx`, `TeamManagementModal.tsx`, and `ScoreCorrectionModal.tsx` following concurrent modification.
  - Reconciled changes without blind overwrites: merged light-mode solid surface styling, high-contrast text, typed venue input, and responsive constraints while preserving all existing logic, CRUD, duplicate detection, and scorekeeping workflows.
- **Manually Typed Tournament Venue / Location Entry:**
  - Removed `<datalist id="tournament-venue-options">` and dropdown requirements from `TournamentFormModal.tsx`.
  - Replaced with a clean, editable text input allowing administrators to type any venue/location freely (e.g., "Municipal Gymnasium Court 1", "Community Center", "Main Plaza").
  - Preserves entered location when editing an existing tournament via name resolution.
  - Automatically links matching existing venues and creates new venue records via `getOrCreateVenue()`, maintaining 100% compatibility with the existing `venue_id` foreign key data model with zero extra venue-management feature footprint.
- **System-Wide Light-Mode Surface Fix:**
  - Identified Tailwind CSS v4 root cause where `@import "tailwindcss";` dark variant evaluated `@media (prefers-color-scheme: dark)` rather than class-based `.dark` on `<html>`, causing dark background styles to activate for OS dark-theme users even in light mode.
  - Added `@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css` and mapped semantic color variables in `@theme`.
  - Standardized solid opaque surfaces (`bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100`) across all modals, dialogs, drawers, and child cards system-wide.
- **Choice Between Automatic vs. Manual Bracket Configuration:**
  - Added segmented toggle `[ Auto ] [ Manual ]` before bracket generation in `TournamentBracketModal.tsx`.
  - **Automatic Generation:** Standard fold-in seed pairings (1 vs 8, 2 vs 7, etc.) and automatic byes.
  - **Manual Configuration:** Interactive Round 1 matchup placement board with team dropdowns, auto-fill, duplicate checking, and admin confirmation.
  - Backend support in `src/lib/bracket-service.ts` with `ManualMatchupSlot[]`, custom initial team ordering, and audit activity logging to `admin_activity_logs`.
- **Removed "Recent Championship Honors" Section:**
  - Removed the "Recent Championship Honors" showcase section from `PublicHome.tsx` per authoritative directive.
  - Preserved all other dashboard and portal contents (Civic Hero Banner, Real-time KPIs, Fast Access Calendar Banner, Next Matches, Upcoming Tournaments, and Community Events Spotlight).
  - Preserved all historical championship and tournament records intact in the database and underlying services.
- **Quality & Test Verification:**
  - TypeScript strict compilation passed with 0 errors (`npx tsc -b`).
  - Production build completed successfully (`vite build` in 3.28s).
  - Executed test suites with 100% pass rate: 13/13 in `stage13-user-adjustments.mjs` and 165/165 across all regression suites (178 total assertions).
  - Executed Chrome DevTools Protocol browser verification capturing light and dark mode screenshots, verifying zero horizontal page overflow at 1366x768 and 1280x800 viewport dimensions.

## [Stage 13 Additions] - 2026-11-28 — User-Requested UI/UX & Bracket Adjustments

### Added & Improved
- **Tournament Host Venue Entry:**
  - Added editable text input with `<datalist id="tournament-venue-options">` in `TournamentFormModal.tsx` labeled "Host Venue / Location".
  - Created `getOrCreateVenue(name, address)` in `src/lib/scheduling-service.ts` enabling typing any facility, court, or field while auto-linking existing city venues and creating custom entries preserving `venue_id` foreign key relations.
- **Tournament Form Sizing & Dialog Overhaul:**
  - Upgraded `Dialog.tsx` with `max-h-[88vh] flex flex-col overflow-hidden` and internal scroll container (`flex-1 overflow-y-auto`), ensuring dialogs fit standard 1366x768 and 1280x800 laptop screens without zooming out.
  - Implemented sticky bottom action button bar (`sticky bottom-0`) in `TournamentFormModal.tsx` keeping Cancel, Save Draft, and Publish actions visible at all times.
- **Team-Add Interface & Transparent Surface Remediation:**
  - Resolved transparent surface root cause in `src/index.css`: defined `--color-canvas`, `--color-surface`, `--color-surface-elevated`, `--color-elevated`, `--color-primary-text`, `--color-muted-text`, and `--color-border` aliases for `:root` and `.dark`.
  - Added solid opaque fallback classes (`bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800`) across all 12 admin modal containers (`TeamManagementModal`, `TournamentActionConfirmModal`, `DeleteMatchModal`, `DuplicateTeamAlertModal`, `PostponeMatchModal`, `RecordMatchResultModal`, `ScheduleMatchModal`, `ScoreCorrectionModal`, `ScoreCorrectionHistoryModal`, `TournamentBracketModal`, `TournamentStandingsModal`, `ManualBracketAdjustModal`).
- **Eliminated Horizontal Table Scrolling on Desktop:**
  - Compacted table layouts in `TournamentsManager.tsx` and `EventsManager.tsx`: removed excessive cell padding, resolved venue names via `resolveVenueInfo`, and eliminated wide static `min-w-` column constraints so desktop/laptop viewports fit cleanly without horizontal scrollbars.
- **Authoritative Retention Notice Wording:**
  - Updated `DAY_20_REMINDER_MESSAGE` in `src/lib/retention.ts` to exact verbatim specification:
    `"Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted."`
  - Updated all test suites and UI displays asserting the retention message.
- **Product Naming & Non-Government Branding:**
  - Renamed platform to "Magsaysay Events & Tournaments" across `index.html`, `PublicHeader.tsx`, `PublicFooter.tsx`, `AdminLayoutShell.tsx`, `AdminLoginGateway.tsx`, `PublicHome.tsx`, `PublicEventsDirectory.tsx`, `PublicTournamentsDirectory.tsx`, `UnifiedPublicCalendar.tsx`, and `PrintableMatchSheet.tsx`.
  - Removed "City", "City Government of Magsaysay", "Republic of the Philippines", and municipal references from user-facing text while preserving technical database identifiers.
- **Modernized Logo Component (`src/components/ui/Logo.tsx`):**
  - Created dynamic vector SVG monogram combining trophy/wings/flame forming an "M" with modern gradient and typography.
  - Deployed across `PublicHeader`, `AdminLayoutShell`, `AdminLoginGateway`, and `PrintableMatchSheet`.
- **Manual Bracket Adjustment Workflow (`ManualBracketAdjustModal.tsx` & `bracket-adjustment-service.ts`):**
  - Built admin-only manual bracket adjustment modal in `TournamentBracketModal.tsx`.
  - Implemented strict safeguards in `checkMatchAdjustmentEligibility`: blocks completed matches, ongoing matches, matches with scores/games/corrections, and matches with active downstream fixtures.
  - Implemented `adjustBracketMatchPairing` preserving bracket node IDs, rounds, and linkage without regenerating the bracket, and logging `MANUAL_BRACKET_ADJUSTMENT` in `admin_activity_logs`.
- **Testing & Verification:**
  - Created automated test suite `test/stage13-user-adjustments.mjs` (10/10 tests passed).
  - Executed Chrome DevTools Protocol browser verification suite `test/stage13-adjustments-browser-verify.mjs` capturing 8 full screenshots across light/dark modes and all updated modals.

## [Stage 13] - 2026-11-28 — Final Polish, Production Verification & Launch

### Completed
- **Readiness Audit & Security Verification:**
  - Complete security audit confirming zero private keys, service role secrets, or passwords exist in client source code, logs, `.env.example`, or documentation.
  - Verified environment fail-safe behavior: client gracefully falls back to local data stores without crashing when environment variables are omitted or placeholders.
  - Confirmed strict data separation under PostgreSQL RLS: public users are restricted to published records, while administrative audit trails, profiles, and locked states remain private.
- **Migration & Database Sequence Verification:**
  - Audited full migration sequence of 11 sequential SQL migrations from baseline schema through Stage 12 retention safeguards.
  - Verified 100% idempotent execution order with zero circular foreign keys or conflicting triggers via `migration-consistency.mjs`.
- **Comprehensive Quality & Regression Testing:**
  - TypeScript strict type checking passed with zero compilation errors (`npx tsc -b`).
  - Production build executed successfully (`vite build`) producing optimized output bundles in 2.30s.
  - Executed all project test suites (18 suites total) with 100% pass rate covering authentication, lockout, peer unlock, retention security, brackets, scheduling, scoring, standings, public portal, reports, and mistake deletion.
  - Executed all Chrome DevTools Protocol browser verification suites across Stages 06 through 12, validating all responsive viewports, modals, and themes.
- **Deployment Documentation:**
  - Documented server-side retention scheduling prerequisites for activating automated daily 25-day cleanup (`pg_cron` / Edge Function cron).
  - Authored comprehensive Deployment Checklist covering environment variables, Supabase prerequisites, admin provisioning steps, hosting configuration, smoke tests, and rollback considerations.

## [Stage 12] - 2026-11-28 — Retention Safeguards & Match Mistake Deletion

### Added
- **Database Safeguards (Migration `20261128000011_stage12_retention_safeguards.sql`):**
  - Database trigger function `public.trg_prevent_invalid_match_deletion()` attached `BEFORE DELETE ON public.matches` to block deletion of matches with recorded scores, completed status, completed match games, score correction history, or parent tournament completed status.
  - Exemption in deletion trigger for `CURRENT_USER = 'magsaysay_retention_worker'` to permit scheduled 25-day purges.
  - Stored procedure `public.delete_scheduled_match_mistake(p_match_id, p_reason, p_admin_id, p_admin_name)` running with `SECURITY DEFINER`, enforcing `public.is_admin()`, requiring non-empty deletion reasons, recording an immutable audit entry in `public.admin_activity_logs`, and safely deleting child schedule records and empty match games.
- **Retention & Mistake Deletion Service (`src/lib/retention.ts`):**
  - 25-day retention calculation (`calculateRetentionStatus`) and reminder constants (`RETENTION_PERIOD_DAYS = 25`, `RETENTION_WARNING_DAYS = 20`).
  - Preserved exact verbatim reminder notice: `"i, the creator of this system will have to delete completed events to conserve databse storage as this system is a free plan only, download any records you want to keep."`
  - Eligibility validation engine `validateMatchDeletionEligibility(matchId)` returning detailed eligibility and reasons.
  - Deletion function `deleteMatchMistake` coordinating database RPC execution or offline fallback with administrative audit logging.
  - Server-side retention cleanup executor `executeRetentionCleanup(now)` documenting server-side cron triggers (`pg_cron` / Supabase Edge Functions).
- **Match Deletion User Interface (`DeleteMatchModal.tsx` & `MatchScheduleManager.tsx`):**
  - Created `src/components/admin/DeleteMatchModal.tsx` displaying fixture details, audit notices, dynamic eligibility evaluation, and mandatory reason inputs.
  - Integrated "Delete Match (Mistake Correction)" action button (`Trash2`) on match table rows in `MatchScheduleManager.tsx`.
  - Added warning banner for ineligible matches explaining exact retention/integrity reasons blocking deletion.
- **Testing & Verification:**
  - Automated test suite `test/stage12-retention-safeguards.mjs` verifying all 23 assertions across retention timeline math, verbatim notice preservation, pre-purge exports, role isolation, DDL trigger integrity, mistake deletion eligibility rules, audit logging, and UI components.
  - Chrome DevTools Protocol browser verification suite `test/stage12-browser-verify.mjs` capturing visual proof across Day-20 retention dashboard banner, match scheduling table, DeleteMatchModal dialog, and ineligible match warning banner.
  - Full regression test run across Stages 05.2 through Stage 11 passing 100%.

## [Stage 11] - 2026-11-28 — Reports & Analytics Export Engine

### Added
- **Reports & Analytics Service (`src/lib/reports-service.ts`):**
  - Data models and query engine for 5 core operational reporting domains: Executive Overview, Community Events Report, Tournament Activity Report, Match Results Report, and Standings & Performance Report.
  - Date interval validation engine (`validateDateRange`) rejecting invalid or inverted date ranges (`endDate < startDate`).
  - Executive Overview calculation deriving events, sports vs esports tournaments, match progression statuses, and registered team totals with selectable date interval filters.
  - Authoritative standings integration strictly calling `calculateTournamentStandings` from Stage 08, ensuring zero duplicate standings logic and 100% adherence to established tiebreaker hierarchies.
  - RFC 4180 compliant CSV export engine (`exportReportToCsv`) with spreadsheet formula-injection protection (neutralizing `=`, `+`, `-`, `@`, `\t`, `\r` prefixes with single quote), RFC-compliant quote and comma escaping, and UTF-8 Byte Order Mark (`\uFEFF`).
  - Structured JSON export engine (`exportReportToJson`) attaching municipal headers, audit timestamp, applied filter context, and record count.
- **Admin Reports UI (`src/components/admin/ReportsManager.tsx`):**
  - Integrated into administrative workspace under `/admin/reports` with dedicated sidebar link (`FileBarChart`).
  - Sub-tab navigation across Executive Overview, Community Events, Tournament Activity, Match Results, and Standings & Performance.
  - Pragmatic Swiss Grid scorecard visualizations: Events by Category progress bars, Tournaments by Discipline breakdown, and Match Progression Status charts.
  - Global filter controls: Start Date, End Date, active range indicator, and Reset All Filters button.
  - Export action buttons triggering direct CSV and JSON file downloads.
  - Municipal print stylesheet (`@media print`): displays clean formal municipal header, generation timestamp, and full data tables while stripping admin sidebar and interactive buttons.
- **Navigation & Routing Integration:**
  - Added `/admin/reports` to `AdminLayoutShell.tsx` navigation sidebar.
  - Configured `App.tsx` router handling `#admin/reports` hash and rendering `ReportsManager`.
  - Added direct "Reports & Analytics" quick action button in `AdminDashboardOverview.tsx`.
- **Testing & Verification:**
  - Node.js test suite `test/stage11-reports-analytics.mjs` verifying all 24 assertions across date validation, KPI math, event/tournament/match filtering, standings consistency, CSV formula protection, JSON validity, and static UI architecture.
  - Chrome DevTools Protocol browser verification suite `test/stage11-browser-verify.mjs` capturing 7 screenshots across light desktop, events tab, tournaments tab, matches tab, standings tab, dark theme, and mobile viewport.
  - Full regression test run across Stages 01–10 passing with 100% success rate.

## [Stage 10] - 2026-11-28 — Public Information Portal & Unified Calendar

### Added
- **Public Portal Aggregation Engine (`src/lib/public-portal-service.ts`):**
  - Unified data retrieval querying published city events, sports tournaments, esports tournaments, matches, and public venues.
  - Automatic on-the-fly calendar derivation from canonical records with zero separate manual calendar entries.
  - Deterministic unique calendar IDs (`event-${id}`, `tournament-${id}`, `match-${id}`) preventing duplication.
  - Multi-day spanning algorithm (`isEntryOnDay`) calculating precise $[startTime, endTime]$ interval intersections against day boundaries.
  - Champion and Runner-Up resolution engine extracting first and second place finishers from tournament awards, standings, or Grand Final elimination nodes.
  - Security filtering strictly querying `.eq('status', 'published')` while keeping unpublished drafts, administrative audit trails (`score_correction_history`), and internal logs strictly hidden.
- **Public Homepage (`src/components/public/PublicHome.tsx`):**
  - Civic municipal hero section with tagline, live date, and primary actions.
  - 4 KPI metric cards: Active Events, Sports Tournaments, Esports Tournaments, and Total Scheduled Matches.
  - Quick Search and Category Navigation pills.
  - Featured Events card grid with badges, date, venue, and "View Details" trigger.
  - Sports & Esports Tournament showcase tabs with discipline icons, format, registered teams, and status indicators.
  - Upcoming Match Fixtures scorecard list with vs display, scheduled time, and venue.
  - Recently Completed Competitions showcase highlighting Champions (🏆) and Runners-Up (🥈).
  - Fast-access Unified Calendar banner linking directly to the full interactive municipal calendar.
- **Public Directories (`PublicEventsDirectory.tsx` & `PublicTournamentsDirectory.tsx`):**
  - Published events directory with real-time title/venue/category search, category filter pills, and date range dropdown (`All Dates`, `Today`, `This Week`, `This Month`, `Upcoming`).
  - Published tournaments directory with Sports vs Esports toggle, discipline dropdown, tournament format filter, and status filter (`All`, `Upcoming`, `Ongoing`, `Completed`).
  - Reusable Swiss Grid cards with responsive badge headers and empty state handling.
- **Unified Public Calendar (`src/components/public/UnifiedPublicCalendar.tsx`):**
  - Responsive Month, Week, and Day views.
  - Multi-category combined filtering allowing simultaneous multi-selection of City Events, Sports Tournaments, Esports Tournaments, and Matches.
  - Status indicators (`Scheduled`, `Ongoing`, `Completed`, `Postponed`, `Cancelled`) with distinct visual styling.
  - Multi-day event spanning rendering continuous bars across all active calendar days.
  - Interactive day selection and item click handling opening the detail modal.
- **Public Modals:**
  - `PublicEventDetailModal.tsx`: Comprehensive event details, timing, venue address, description, and "Show in Calendar" action.
  - `PublicTournamentDetailModal.tsx`: Public tournament hub featuring Overview, Participating Teams, Match Schedule & Results, Standings (for round robin/league), and Interactive Bracket view (for elimination), strictly concealing administrative controls.
  - `CalendarEntryDetailModal.tsx`: Calendar item details with quick fixture breakdown, tournament title, champion callouts, and direct cross-navigation to tournament/event hubs.
- **Routing & Navigation:**
  - Updated `PublicHeader.tsx` with dedicated navigation tabs: `Home`, `City Events`, `Tournaments`, and `Unified Calendar`.
  - Configured `App.tsx` routing and hash listeners for `#home`, `#events`, `#tournaments`, and `#calendar` with cross-component modal opening.
- **Testing & Verification:**
  - Node.js test suite `test/stage10-public-portal.mjs` verifying all 17 assertions covering public security, calendar derivation, multi-category filtering, multi-day spanning, search, and static UI architecture.
  - Chrome DevTools Protocol browser verification suite `test/stage10-browser-verify.mjs` capturing 9 screenshots across desktop light, dark, event modal, tournament modal, calendar month view, calendar week view, and mobile viewports.
  - Full regression test run across Stages 02–08 passing with 100% success rate.

## [Stage 08] - 2026-11-28 — Final Results, Scorekeeping & Standings Engine

### Added
- **Database Schema & Transactional Stored Procedures (`supabase/migrations/20261128000010_stage08_scoring_standings.sql`):**
  - Added `is_draw boolean NOT NULL DEFAULT false` to `public.matches`.
  - Added `draws integer NOT NULL DEFAULT 0 CHECK (draws >= 0)` to `public.standings`.
  - Extended `score_correction_history` schema with match-level tracking: `correction_type`, previous vs updated winner team IDs, and previous vs updated team wins. Relaxed `corrected_by` to allow `NULL` for service role compatibility.
  - Implemented trigger `trg_immutable_score_correction_history` with trigger function `prevent_score_correction_history_tampering()` raising exception `P0001` on any attempt to update or delete audit records.
  - Implemented stored procedures with `SECURITY DEFINER` and transactional advisory locks:
    - `public.recalculate_tournament_standings(p_tournament_id uuid)`
    - `public.finalize_match_result_transactional(...)`
    - `public.correct_match_score_transactional(...)`
    - `public.complete_tournament_transactional(...)`
- **Scoring & Standings Service (`src/lib/scorekeeping-service.ts`):**
  - Best-of-N series threshold math for Best-of-1, Best-of-3, Best-of-5, and Best-of-7 formats.
  - Validation engine rejecting negative scores, non-integers, self-matches, ties in knockout stages, and un-reactivated postponed matches.
  - Permitted draw outcomes specifically for Football Round Robin / League fixtures (3 pts win, 1 pt draw, 0 loss).
  - Single Elimination and Double Elimination bracket progression routing updating existing downstream matches in-place without tree regeneration.
  - Grand Finals and `GF-RESET` conditional activation upon Lower Bracket champion victory.
  - Downstream conflict detection blocking unsafe score corrections that alter winners when downstream rounds are already active or finished.
  - Deterministic tie-breaker standings calculation: Points > Wins > Head-to-Head > Goal/Point Differential > Points For > Team Name.
  - Tournament completion workflow assigning Champion, Runner-up, and activating 25-day retention protection trigger.
- **User Interface Components:**
  - `RecordMatchResultModal.tsx`: Swiss Grid modal for entering series wins, game breakdown scores, and football draw outcome.
  - `ScoreCorrectionModal.tsx`: Score revision modal requiring non-empty justification and performing downstream conflict check.
  - `ScoreCorrectionHistoryModal.tsx`: Complete audit trail drawer displaying correction timestamps, administrators, diffs, and notes.
  - `TournamentStandingsModal.tsx`: Points table modal displaying MP, W, L, D, PF, PA, PD, PTS, clinch/elimination status, and tiebreak hierarchy.
  - Integrated into `MatchScheduleManager.tsx` (Score, Correct, and History actions), `TournamentBracketModal.tsx` (interactive match scoring and Tournament Complete trigger), and `TournamentsManager.tsx` (Standings action button).
- **Testing & Verification:**
  - Node.js test suite `test/stage08-scoring.mjs` verifying all 23/23 assertions across DDL, validation, progression, standings, audit trail, and tournament completion.
  - Chrome DevTools Protocol browser verification suite `test/stage08-browser-verify.mjs` capturing desktop light, dark, and mobile viewports.
  - Regression testing passing 100% across all 9 previous test suites.

## [Stage 07] - 2026-11-28 — Game Scheduling, Conflict Detection & Printable Match Sheets

### Added
- **Database Migration (`supabase/migrations/20261128000009_stage07_scheduling.sql`):**
  - Relaxed `match_schedule_history.changed_by` to allow `NULL` for background service and test runs.
  - Inserted canonical municipal venues into `public.venues` (`Magsaysay City Gymnasium`, `Youth Cyber Hub`, `Magsaysay Sports Complex Court B`, `Municipal Football Field`, `Magsaysay Municipal Plaza`, `Barangay Baywalk Park`, `Civic Center Auditorium`).
  - Upgraded transactional match scheduling procedure `public.schedule_match_transactional` with half-open interval overlap `[start, end)` using PostgreSQL `tstzrange` and excluded postponed/cancelled matches from blocking venues.
  - Created `public.postpone_match` stored procedure for audit-logged fixture postponements.
  - Created `public.check_schedule_conflicts` read-only preview function.
- **Scheduling Service (`src/lib/scheduling-service.ts`):**
  - Client and server conflict detection engine enforcing $[S, E)$ half-open intervals with zero false positives on back-to-back matches.
  - Fixture hydration attaching tournament titles, sport taxonomy, team names, and venue addresses.
  - Match scheduling, rescheduling with audit reasons, and postponement logic preserving bracket node IDs.
  - Filter and query methods supporting status, tournament, venue, and date filters.
- **User Interface Components:**
  - `MatchScheduleManager.tsx`: Swiss Grid match scheduling dashboard with KPI summary cards, filter bar, and fixture table.
  - `ScheduleMatchModal.tsx`: Scheduling and rescheduling modal with live conflict detection alerts and duration presets.
  - `PostponeMatchModal.tsx`: Postponement modal recording reasons while preserving tournament bracket positions.
  - `PrintableMatchSheet.tsx`: Official municipal match sheet layout with municipal letterhead, fixture details, game scorecard table, regulations, and official signature blocks.
  - Wired `/admin/schedules` route into `src/App.tsx` and `AdminLayoutShell.tsx`.
- **Testing & Verification:**
  - Node.js test suite `test/stage07-scheduling.mjs` (19/19 passed).
  - Chrome DevTools Protocol browser verification suite `test/stage07-browser-verify.mjs` verifying modal rendering, scheduling, dark mode, mobile responsiveness, and print sheet preview.

## [Stage 06] - 2026-11-28 — Elimination Brackets & Series Scoring

### Added
- **Bracket Generation Algorithms (`src/lib/bracket-service.ts`):**
  - Standard fold-in seed ordering for Power-of-Two bracket sizes ($S = 2^{\lceil \log_2 N \rceil}$).
  - Single Elimination bracket generation with automated first-round bye allocation and automatic progression into Round 2 slots.
  - Double Elimination bracket generation supporting Upper (Winners) Bracket, Lower (Losers) Bracket, Grand Final (`GF-M1`), and Reset Final (`GF-RESET`).
  - Round Robin and League qualification validation rejecting elimination bracket generation unless configured with `qualification_slots >= 2`.
  - Comprehensive bracket retrieval functions structured into round columns and match cards (`getTournamentBracketTree`).
  - In-memory store fallback (`localMatchesStore`) ensuring seamless offline development.
- **Database Index Migration (`supabase/migrations/20261128000008_stage06_bracket_indexes.sql`):**
  - Composite B-Tree index `idx_matches_bracket_tree_lookup` on `(tournament_id, bracket_type, round_number, match_number)`.
  - Partial unique index `idx_matches_tournament_node_unique` on `(tournament_id, bracket_node_id) WHERE bracket_node_id IS NOT NULL`.
- **Swiss Grid & Scorecard User Interface (`src/components/admin/TournamentBracketModal.tsx`):**
  - Modal component implementing Swiss Grid and Scorecard styling with dark and light mode support.
  - Monospace seed and score indicators (`font-mono`), uppercase round headers, and status badges.
  - Bracket generation, regeneration confirmation modal, and atomic bracket clearing controls.
  - Integrated into `src/components/admin/TournamentsManager.tsx` with dedicated "Brackets" column and `GitFork` trigger button.
- **Verification Suites:**
  - Node.js unit and integration test suite `test/stage06-brackets.mjs` covering 17 assertions across seeding, byes, double elimination, top-N qualification, data integrity, and DDL checks.
  - Chrome DevTools Protocol (CDP) automated browser verification suite `test/stage06-browser-verify.mjs` verifying modal rendering, bracket generation, dark theme, and mobile viewport responsiveness.

### Fixed
- Static assertion alignment in `test/stage06-brackets.mjs` ensuring explicit label matches for Grand Final and Reset Final.

---
name: magsaysay-city-development
description: Guides the development of the web-based Events and Tournament Management System for Magsaysay City. Activates when designing, planning, implementing, testing, or reviewing community events, sports tournaments (Round Robin, League, Single and Double Elimination), elimination brackets with series scoring, game schedules, standings, Leaflet interactive maps, reports, 25-day data retention, administrator workflows, and approved operational features (Calendar View, Printable Match Sheets, Public Search/Filters, Admin Dashboard Overview, Schedule Conflict Detection, Postponed/Cancelled Statuses, Data Backup/Restoration, Responsive Design, Duplicate Team Detection, and Draft/Publish).
---

# Magsaysay City Development
## Events & Tournament Management System — Authoritative Development Skill

This skill is the sole authoritative engineering guide for designing, developing, testing, and deploying the **Magsaysay City – Events & Tournament Management System**. All AI agents and developers working in this workspace must adhere strictly to the architecture, scope, database design, security rules, and development sequence specified herein.

---

## 1. Skill Identity & Core Mission

- **System Name**: Magsaysay City – Events & Tournament Management System
- **Core Purpose**: A dedicated, streamlined web application that allows administrators to manage community events and sports tournaments in Magsaysay City, while providing the public with an open, accountless informational portal to browse event calendars, tournament brackets, game scores, team standings, venue maps, and competition results.
- **Audience & Access Model**:
  - **Administrators**: Equal-permission local government and sports coordinators who log in to an overview dashboard to draft and publish events, configure tournaments, schedule games with automated conflict detection, input final scores, export official reports and printable match sheets, perform data backups, and oversee administrative accounts.
  - **Public Visitors (Citizens & Guests)**: Accountless, view-only access to all **published** events, tournament brackets, game scores, team standings, champions, calendar views, and venue locations without registration or login.
- **Primary Operational Focus**: Pure event coordination, sports tournament administration, and public information dissemination.

---

## 2. Strictly Excluded Features

The following features, systems, and concepts are **explicitly forbidden** and must **NEVER** appear in requirements, database schemas, API routes, user interfaces, or implementation code:

| Excluded Item | Strict Directive |
|---|---|
| **Barangay RESQ / Emergency Systems** | Completely excluded. No disaster coordination, incident intake, dispatch, rescue teams, or emergency services. |
| **Barangay Management / Governance** | Excluded. Focus is strictly city-wide community events and sports tournaments. |
| **SMS Notifications & Gateways** | Completely excluded. No SMS alerts, cellular verification, Twilio/Semaphore integrations, or SMS delivery logs. |
| **Announcements Module** | Completely excluded. No announcement feeds, announcement authoring, broadcast banners, or bulletin boards. |
| **Messaging & Social Communication** | Completely excluded. No chat rooms, direct messages, comments, user forums, or social networking features. |
| **Resident Accounts & Registration** | Completely excluded. The public portal is strictly accountless. No public signup or resident profiles exist. |
| **Player Registration & Player Profiles** | Completely excluded. Teams are registered and managed as collective units by administrators; individual player rosters and personal player profiles are not supported. |
| **Team Performance Statistics & Separate Analytics** | **Completely excluded**. Do NOT add player or team performance analytics, advanced efficiency ratings, shot charts, or historical trend modules. Standings and rankings alone provide competition standing. |
| **Live Scoring** | Completely excluded. No tick-by-tick, play-by-play, or live in-game clock scoring. Scores are entered as final results post-game. |
| **Participant GPS Tracking** | Completely excluded. No mobile telemetry, background GPS tracking, or real-time location monitoring. Maps show fixed venue locations only. |
| **Super Admin Role** | Completely excluded. All administrators share identical and equal operational permissions. |
| **Separate Scorer Accounts** | **Completely excluded**. Match results and final series scores are directly entered and corrected by authorized administrators; no dedicated or separate scorer account tier exists. |

*Rule*: Do not introduce replacement communication, social, or emergency features for anything removed.

---

## 3. Technology Stack Baseline & Responsive Architecture

The project uses modern, accessible, free-tier-compatible open-source technologies:

| Technology | Purpose | Free-Tier & Architectural Considerations |
|---|---|---|
| **React.js** | Frontend Application | Component-driven UI, responsive views, interactive brackets, calendar views, and standings tables. |
| **Tailwind CSS** | Styling & Design System | High-contrast, mobile-first design tokens, responsive breakpoints, clear typography, and clean layouts. |
| **Supabase** | Backend Services & Auth | Supabase Auth for Admin login; Supabase Storage for event posters and logos; PostgREST client. |
| **PostgreSQL** | Relational Database | Hosted on Supabase. Relational integrity, foreign keys, constraints, and automated retention jobs. |
| **Leaflet** | Interactive Map Library | Lightweight, mobile-friendly map rendering with custom venue markers and popups. |
| **OpenStreetMap** | Map Tile Provider | Free, open-access map tiles for venue location display and external directions links. |
| **Vercel** | Hosting & Deployment | Serverless deployment platform for the web application (free hobby tier). |
| **GitHub** | Version Control | Source code repository and change tracking. |
| **Visual Studio Code** | Development Environment | Standardized IDE environment. |

### Responsive Design Mandate
- **Entire Application Coverage**: Both the Public Information Portal and the Administrator Dashboard must be fully responsive and optimized for mobile devices (smartphones from 360px width upwards), tablets, and desktop displays.
- **Adaptive Components**:
  - **Tournament Brackets**: Horizontal touch-scrolling, drag-to-pan, and zoom controls on narrow screens.
  - **Standings Tables**: Horizontal scroll with sticky team name columns or card-based responsive views on mobile.
  - **Calendar View**: Fluid adaptation between a full monthly grid on desktop and a compact agenda/day list on mobile viewports.
  - **Admin Tables & Forms**: Stacked form fields, touch-friendly inputs (minimum 44×44px touch targets), and responsive action menus.

### Free-Tier Operating Constraints
- Free-tier plans impose hard quotas on database storage, bandwidth, and asset storage.
- The system must not assume infinite storage, continuous automated background workers, or unmetered serverless execution.
- The **25-day automated data retention policy** is a mandatory, core architectural constraint designed specifically to prevent database storage overflow.
- Data backup features must operate within Supabase free-plan export capabilities (table-level JSON/CSV downloads and pg_dump via Supabase CLI).

---

## 4. System Modules & Functional Requirements

### A. Administrator Management & Dashboard Overview
- **Equal Permissions**: Multiple administrator accounts are supported; all Admins possess identical privileges. There is no hierarchical Super Admin.
- **Admin-Only Account Creation**: Only an existing active Admin can create a new Admin account. No self-registration or public sign-up exists.
- **Account Lifecycle**: Admins can view all admin accounts, edit account profile details, deactivate accounts, reactivate accounts, and delete accounts.
- **Authentication**: Secure email and password authentication mediated by Supabase Auth.
- **Password Policy**: Strong password requirements (minimum 8 characters, requiring uppercase, lowercase, numbers, and symbols).
- **Brute-Force Account Lockout**:
  - Consecutive failed login attempts are tracked per account.
  - 15 consecutive incorrect password attempts trigger a 30-minute automatic account lockout. An active, unlocked peer administrator may unlock the account earlier. Self-unlocking is prohibited. The failed-attempt counter resets when the lockout expires or an authorized peer unlocks the account.
- **Password Expiration**: No mandatory periodic password changes.
- **Admin Dashboard Overview**:
  - High-level operational summary cards:
    - Upcoming published & draft events count.
    - Active/ongoing tournaments count.
    - Matches scheduled for today and this week.
    - Matches pending score submission.
    - Schedule conflict alerts.
    - Day 20 storage warning banner.
  - Quick action shortcuts (Create Event, Schedule Match, Enter Final Scores, Export Reports, Generate Backup).
- **Activity Logging**: All admin actions are permanently recorded in the Admin Activity Log.

### B. Events Management & Calendar View
- **Event Lifecycle & Draft/Publish Workflow**:
  - Events have two distinct publication states: `draft` and `published`.
  - **Draft Records**: Editable work-in-progress events visible **only to administrators**. Drafts must **NEVER** appear on the public portal, public calendar, or public search results.
  - **Published Records**: Once verified by an Admin, the status changes to `published`, making the event instantly visible to public visitors.
- **Event Lifecycle Statuses**: `upcoming`, `ongoing`, `completed`, `cancelled`.
- **Event Attributes**:
  - Title and detailed description.
  - Category / type (e.g., Cultural, Civic, Youth, Environmental, Holiday Festival).
  - Start date and time; End date and time.
  - Venue name, physical address, and geographic coordinates (latitude and longitude).
  - Poster image URL (uploaded to Supabase Storage `event-posters` bucket).
  - Publication status: `draft` or `published`.
  - Status: `upcoming`, `ongoing`, `completed`, `cancelled`.
  - `completed_at` timestamp (triggers the 25-day retention countdown).
- **Calendar View**:
  - Interactive calendar displaying all scheduled community events alongside tournament match dates.
  - Monthly, weekly, and daily view toggles.
  - Public visitors see only published events and match fixtures.
  - Admins can view both draft and published items with distinct visual indicators.
- **Interactive Venue Pin**: Venue coordinates display on Leaflet maps with an external directions link.

### C. Tournament Management & Duplicate Team Detection
- **Supported Tournament Formats**:
  1. **Round Robin**: All participating teams play against every other team in the group or tournament.
  2. **League**: Structured multi-week or seasonal competition with cumulative point tables and standings.
  3. **Single Elimination**: Traditional knockout tournament where a single loss eliminates a team.
  4. **Double Elimination**: Two-bracket knockout tournament (Upper/Winner's Bracket and Lower/Loser's Bracket), where a team must lose twice to be eliminated, concluding with a Championship Final (and conditional reset match if the lower bracket winner defeats the upper bracket winner).
- **Tournament Setup & Draft/Publish Workflow**:
  - Title, sport discipline, tournament format, official rules, host venue, start date, end date, qualification slots.
  - Publication status: `draft` (setup phase, teams being added, brackets drafted) vs. `published` (live competition visible to public).
  - Status: `upcoming`, `ongoing`, `completed`, `cancelled`.
  - `completed_at` timestamp (triggers the 25-day retention countdown).
- **Approved Tournament Disciplines (Traditional Sports & Esports)**:
  - The system officially supports 5 approved Traditional Sports and 4 approved Esports categories:
    1. **Traditional Sports**:
       - **Basketball**: Timed regulation quarters (standard 4 quarters), aggregate team points, fouls, standard series formats (BO1, BO3, BO5).
       - **Volleyball**: Set-based scoring (standard 25-point sets, deciding 15-point set), best-of-3 or best-of-5 sets.
       - **Badminton**: 21-point rally games (2-point lead rule), singles or doubles team matchups, best-of-3 games.
       - **Football**: Timed regulation halves (45-minute halves), goals scored, draw-supported league standings (3 PTS win, 1 PTS draw, 0 PTS loss).
       - **Pickleball**: Rally/side-out game scoring (standard 11 or 15 points, win by 2), best-of-3 games.
    2. **Esports Disciplines**:
       - **Mobile Legends: Bang Bang (MLBB)**: 5v5 MOBA draft matchups, map wins/losses, best-of-1, best-of-3, best-of-5, or best-of-7 series format.
       - **Call of Duty: Mobile (CODM)**: Squad/team tactical modes (Search & Destroy, Hardpoint, Control), map round wins, best-of-3 or best-of-5 series.
       - **PUBG**: Squad battle royale format; points awarded based on cumulative placement rank points + kill points across scheduled tournament lobbies, or custom squad elimination matchups.
       - **Blood Strike**: Squad tactical battle royale / team fight format; placement points and elimination scores across match lobbies or head-to-head bracket series.
  - **Operational Differences Between Traditional Sports and Esports**:
    - **Physical Courts vs. Cyber/Digital Hubs**: Traditional sports require physical municipal courts or fields (e.g., Magsaysay City Gymnasium, Municipal Football Field) with physical space interval conflict detection. Esports tournaments can be hosted at a municipal gaming hub, LAN arena, or staged online, with flexible lobby schedules and concurrent digital matches.
    - **Match Pacing & Series Scoring**: Traditional sports follow physical regulation clocks or sets; esports series (BO3/BO5) advance based on game map completions. The system supports individual game breakdowns (`match_games`) within a series for all disciplines without forcing identical quarter/set semantics across disparate games.
    - **Standings & Tiebreakers**: Traditional sports standings rely on standard points, goal/point differential, and head-to-head records. Esports standings reflect map differentials, placement points + elimination points (for battle royale disciplines), or game series wins.
    - **Strict Exclusions**: Individual player telemetry, KDA stats, or athlete tracking are excluded; only collective team results and standings are recorded.
- **Participating Team Management**:
  - Admins register and manage teams (Team Name, Affiliation/Barangay/School, optional Logo/Badge).
  - **No Player Registration**: The system manages collective teams only; individual player rosters and personal athlete profiles are strictly excluded.
- **Duplicate Team Detection**:
  - When an Admin enters or edits a team name, the system performs an automatic case-insensitive and whitespace-trimmed similarity check against existing teams in the tournament.
  - **Business Rule**: The system must **warn administrators with an explicit duplicate alert modal** (e.g., *"A team named 'Barangay 1 Warriors' already exists in this tournament"*). It must **NEVER automatically merge teams**. The administrator retains final authority to proceed, rename, or cancel.
- **Configurable Qualification Slots**:
  - In Round Robin and League formats, Admins configure how many top teams advance to subsequent playoff/elimination rounds (e.g., "Top 4 advance to Semifinals").
  - The standings engine calculates and highlights qualifying teams vs. eliminated teams based on points and tiebreakers.
- **Automatic Bracket Generation**:
  - Generates initial elimination bracket trees based on seedings or standings rankings.
  - Automatically advances winning teams to the next round upon match series completion.
  - In Double Elimination, automatically routes losers from the Upper Bracket into the appropriate round of the Lower Bracket.
- **Champions & Awards**:
  - At tournament conclusion, Admins record the official Champion, Runner-up, 3rd Place, and special awards (e.g., Tournament MVP, Best Defensive Team, Sportsmanship Award).

### D. Elimination Brackets and Series Scoring
- **Visual Bracket Rendering**:
  - Interactive, tree-structured bracket interface displaying rounds from opening matches through the Finals.
  - Separate Upper and Lower Brackets displayed cleanly for Double Elimination tournaments.
  - Mobile touch support: horizontal scroll, pinch-to-zoom, and drag-pan.
- **Matchup Node Contents**:
  - Seed and Name for Team A and Team B.
  - Overall Series Score (e.g., `2 - 1`).
  - Individual Game Scores breakdown (e.g., `G1: 88-82, G2: 75-79, G3: 90-85`).
  - Best-of Format Badge (e.g., `Best of 3`).
  - Match status badges (`Scheduled`, `Ongoing`, `Completed`, `Postponed`, `Cancelled`).
  - Advancing Team clearly highlighted; eliminated team visually subdued.
  - Scheduled game time and venue marker.
- **Supported Series Formats**:
  - **Single Game (`best_of_1`)**: Single match decides the series winner.
  - **Best of 3 (`best_of_3`)**: First team to win 2 games wins the series.
  - **Best of 5 (`best_of_5`)**: First team to win 3 games wins the series.
  - **Best of 7 (`best_of_7`)**: First team to win 4 games wins the series.
  - **Custom Best-of (`best_of_custom`)**: Configurable odd integer (First to `(N + 1) / 2` wins).
- **Progression Logic**: The system automatically computes series wins. When a team reaches the required win threshold, the series status becomes `completed`, the winner automatically advances to the next bracket matchup, and the loser is either routed to the lower bracket (Double Elimination) or eliminated (Single Elimination).

### E. Game Scheduling, Conflict Detection & Scoring
- **Game Lifecycle & Expanded Statuses**:
  - Match statuses: `scheduled`, `ongoing`, `completed`, `postponed`, `cancelled`.
  - **Postponed and Cancelled Rules**:
    - **Never count as completed games**: Postponed and cancelled matches must not increment matches played or award points in standings.
    - **Brackets**: Postponed matches display a warning badge; cancelled matches indicate cancellation without advancing an unearned winner unless an official administrative walkover/forfeit is recorded.
    - **Schedule Preservation**: When a match is postponed or rescheduled, the system records previous date, time, and venue in `match_schedule_history`.
- **Schedule Conflict Detection**:
  - When an Admin creates or reschedules a match or event, the system automatically checks for two types of conflicts:
    1. **Venue Conflict**: Checks if the chosen venue is already booked for another event or match during an overlapping time window (configurable default duration, e.g., 2 hours).
    2. **Team Conflict**: Checks if either Team A or Team B is already scheduled to play another match at an overlapping time or within a minimum rest buffer.
  - **Business Rule**: System alerts the Admin with an explicit warning dialog detailing the conflicting match/event and prevents accidental double-booking unless an Admin explicitly overrides with an acknowledged reason.
- **Final Scoring Workflow**:
  - **No Live Scoring**: Admins enter final scores after the game concludes.
  - Scores are entered game by game until a team clinches the series.
  - Once submitted, scores immediately become visible to public visitors and update brackets and standings.
- **Score Correction & Standings Synchronization**:
  - Admins can correct previously entered scores.
  - **Business Rule**: Every score correction **must automatically trigger recalculation of affected tournament standings and bracket progressions**.
  - All corrections are logged in `score_correction_history` (Match ID, Game #, previous scores, corrected scores, Admin ID, reason, timestamp).

### F. Standings and Rankings
- **Automated Calculation Engine**: Recalculates standings immediately upon game score submission for Round Robin and League tournaments.
- **Metrics Calculated**:
  - Matches Played (MP) (strictly completed matches only; excludes postponed and cancelled).
  - Wins (W) and Losses (L).
  - Points (PTS) (e.g., standard 3 for win, 1 for draw, 0 for loss, or sport-configured).
  - Points/Goals For (PF) and Points/Goals Against (PA).
  - Point/Goal Differential (PD = PF - PA).
  - Win Percentage (PCT = W / MP).
  - Current Rank.
- **Qualification Badging**: Visual indicators for teams that have clinched a qualification slot vs. teams mathematically eliminated.
- **Final Standings**: Full final standings table published at tournament conclusion alongside official champions and awards.
- *Strict Rule*: No separate team performance statistics or analytics modules. Standings alone govern team ranking.

### G. Interactive Maps
- **Map Engine**: Leaflet paired with OpenStreetMap tiles.
- **Functionality**: Interactive venue markers across Magsaysay City.
- **Pin Popups**: Venue Name, Address, scheduled events and games, and an external directions link.
- **Strict Privacy Rule**: Fixed venue coordinates only. **No participant GPS tracking or real-time mobile tracking.**

### H. Public Information Portal, Public Search and Filters
- **Open & Informational**: Accessible to all citizens and visitors with zero login, account creation, or cookie gating. Fully responsive on mobile, tablet, and desktop.
- **Public Search and Filters**:
  - **Keyword Search**: Instant search bar querying across published event titles, descriptions, tournament names, team names, and venue names.
  - **Multi-Faceted Filtering**:
    - Filter by Content Type (Events vs. Tournaments vs. Matches).
    - Filter by Category / Sport Discipline (Basketball, Volleyball, Badminton, Football, Pickleball, MLBB, CODM, PUBG, Blood Strike, Cultural, Civic, etc.).
    - Filter by Tournament Format (Round Robin, League, Single Elimination, Double Elimination).
    - Filter by Date Range (Today, This Week, This Month, Custom Dates).
    - Filter by Venue.
    - Filter by Match/Event Status (`Upcoming`, `Ongoing`, `Completed`).
  - **Strict Business Rule**: **Only published records are searchable and visible to the public.** Draft records, private notes, and internal admin logs are strictly excluded from search indexes and public API queries.
- **Public Content Available**:
  - Calendar View & List View of published community events and match schedules.
  - Participating teams and organizational affiliations.
  - Ongoing games and final game results.
  - Interactive elimination brackets with series scores and individual game results.
  - League and Round Robin standings tables with qualification indicators.
  - Official tournament champions, runners-up, and award winners.
  - Event and tournament history within the active 25-day retention window.

### I. Reports, Analytics & Printable Match Sheets
- **Printable Match Sheets**:
  - Dedicated pre-match printable sheet formatted for table officials, referees, and scorekeepers:
    - Match Number, Round, Tournament Title, Date, Scheduled Time, Venue/Court.
    - Team A Name vs. Team B Name.
    - Designated table for recording quarterly/set scores, individual games in a series, timeouts, and fouls.
    - Official sign-off blocks for Referees, Scorers, and Team Captains.
  - Post-match printable final score sheet summarizing verified final results and series status.
- **Administrative Report Generation**:
  1. Community Events Conducted Report.
  2. Tournaments Conducted Report.
  3. Participating Teams Directory.
  4. Match Results & Final Score Sheets.
  5. Final Tournament Brackets (bracket tree view).
  6. Final Standings & Points Tables.
  7. Champions & Awards Summary.
  8. Operational Activity Summaries.
- **Export Formats**:
  - **Excel (`.xlsx`)**: Multi-sheet formatted workbooks.
  - **CSV (`.csv`)**: Clean tabular data for archiving.
  - **PDF (`.pdf`)**: Formatted for printing and official local government records.

---

## 5. Database, Storage Management, 25-Day Retention & Backups

Because the system operates on free-tier infrastructure (Supabase and Vercel), storage conservation is a critical requirement. The following automated lifecycle governs data retention:

### The 25-Day Retention Schedule
1. **Day 0 (Completion Date)**:
   - When an event or tournament concludes, an Admin marks its status as `completed`, which automatically timestamps `completed_at = now()`.
2. **Days 1 to 19 (Active Retention)**:
   - The completed event or tournament remains fully visible on the public portal and accessible in the Admin panel.
3. **Day 20 to Day 24 (Download Reminder Window)**:
   - Exactly on Day 20 (5 days before automatic deletion), display the following **exact, verbatim warning message** prominently on the Administrator Dashboard:
     > `"i, the creator of this system will have to delete completed events to conserve databse storage as this system is a free plan only, download any records you want to keep."`
   - During Days 20–24, Admins have a dedicated window to export and download all match sheets, brackets, standings, and event summaries in `.xlsx`, `.csv`, or `.pdf`.
4. **Day 25 (Automated Permanent Deletion)**:
   - An automated background procedure permanently deletes all records completed 25 or more days ago:
     - The completed event or tournament record is deleted.
     - **Cascading Deletion**: All associated match schedules, individual game scores, series records, bracket nodes, standings records, awards records, and generated report files are deleted.
     - **Storage Asset Deletion**: Associated poster images and uploaded files in Supabase Storage buckets are permanently purged.
   - *Rule*: Downloading records is strictly the administrators' responsibility. Records **MUST STILL BE DELETED on Day 25** regardless of whether an Admin downloaded them.

### Data Backup and Restoration
- **Design Around Free-Plan Realities**:
  - Supabase free tier does not support automated point-in-time recovery (PITR) without a paid add-on.
  - The application implements **structured database snapshot exports**:
    - Admins can generate a full database JSON/CSV backup package (events, tournaments, teams, matches, scores, standings, activity logs) with one click from the Admin panel before the Day 25 purge occurs.
    - Database backup files are timestamped and downloadable directly to the Admin's local machine.
  - **Restoration Workflow**:
    - An administrative restoration interface validates uploaded backup JSON schemas, checks relational integrity, and safely re-populates archived tournament or event data if an administrator needs to restore an archived competition.

### Retention Protections
- **Active Records Protected**: Events and tournaments with status `upcoming` or `ongoing` must **NEVER** be deleted by the retention job.
- **Admin Accounts Protected**: Administrator accounts (`admin_profiles` and `auth.users`) are **PERMANENT** and must never be deleted or purged by automated jobs.
- **Activity Logs**: Admin activity logs are also retained for 25 days before automated purging.
- **No Storage Dashboard**: Storage is governed by automatic programmatic rules; no manual storage monitoring dashboard is required.
- **File Upload Limits**: No application-level arbitrary file-size limit is imposed, subject only to the physical technical limits of the hosting provider.

---

## 6. Admin Activity Logs

The system automatically logs all significant administrative actions to ensure accountability, auditability, and traceability:

- **Actions Logged**:
  - Event creation, modification, publication status change (draft → published), rescheduling, status changes, and deletion.
  - Tournament creation, modification, publication status change, status changes, and deletion.
  - Participating team additions, edits, and removals.
  - Duplicate team detection warnings acknowledged by Admin.
  - Schedule conflict overrides acknowledged by Admin.
  - Match scheduling, postponements, cancellations, and venue changes.
  - Initial score submissions and all score corrections.
  - Admin account creation, deactivation, reactivation, deletion, and manual unlock.
  - Report generation, printable match sheet generation, and data backup exports/restorations.
- **Log Entry Schema**:
  - `id`: Unique UUID identifier.
  - `admin_id`: UUID reference to the acting administrator.
  - `admin_name`: Full name of the acting administrator (cached for reporting).
  - `action`: Standardized action code (e.g., `EVENT_PUBLISH`, `SCORE_CORRECT`, `MATCH_POSTPONE`, `BACKUP_EXPORT`).
  - `affected_record_type`: Table name of the affected entity.
  - `affected_record_id`: UUID of the affected entity.
  - `previous_values`: JSONB snapshot of data before modification.
  - `updated_values`: JSONB snapshot of data after modification.
  - `created_at`: Timestamp with timezone (default `now()`).
- **Retention**: Activity logs are automatically retained for 25 days before automated purge.

---

## 7. Relational Database Schema Specification

Below is the complete, updated PostgreSQL relational schema incorporating all approved features:

```sql
-- 1. Administrator Profiles (linked to Supabase auth.users)
CREATE TABLE public.admin_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text UNIQUE NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  is_locked boolean NOT NULL DEFAULT false,
  locked_until timestamptz,
  failed_login_attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Venues
CREATE TABLE public.venues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Community Events (with Draft/Publish & Calendar View support)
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
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  status text NOT NULL CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')) DEFAULT 'upcoming',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Index for public search and calendar queries (published only)
CREATE INDEX idx_events_public_lookup ON public.events (publication_status, start_time)
  WHERE publication_status = 'published';

-- 4. Tournaments (with Draft/Publish support)
CREATE TABLE public.tournaments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  sport_type text NOT NULL, -- Traditional Sports (Basketball, Volleyball, Badminton, Football, Pickleball) or Esports (MLBB, CODM, PUBG, Blood Strike)
  format text NOT NULL CHECK (format IN ('round_robin', 'league', 'single_elimination', 'double_elimination')),
  rules text,
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  start_date date NOT NULL,
  end_date date,
  qualification_slots integer NOT NULL DEFAULT 0,
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  status text NOT NULL CHECK (status IN ('upcoming', 'ongoing', 'completed', 'cancelled')) DEFAULT 'upcoming',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_tournaments_public_lookup ON public.tournaments (publication_status, status)
  WHERE publication_status = 'published';

-- 5. Participating Teams (with Duplicate Detection Index)
CREATE TABLE public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  name text NOT NULL,
  organization text,
  logo_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Case-insensitive index for fast duplicate team name detection per tournament
CREATE INDEX idx_teams_duplicate_check ON public.teams (tournament_id, lower(trim(name)));

-- 6. Tournament Matches (Series Level with Postponed/Cancelled Statuses & Conflict Detection)
CREATE TABLE public.matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  round_number integer NOT NULL DEFAULT 1,
  match_number integer NOT NULL DEFAULT 1,
  bracket_type text NOT NULL DEFAULT 'upper' CHECK (bracket_type IN ('upper', 'lower', 'final', 'round_robin')),
  bracket_node_id text,
  series_format text NOT NULL DEFAULT 'best_of_1' CHECK (series_format IN ('best_of_1', 'best_of_3', 'best_of_5', 'best_of_7', 'best_of_custom')),
  custom_best_of_target integer,
  team_a_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_b_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_a_wins integer NOT NULL DEFAULT 0,
  team_b_wins integer NOT NULL DEFAULT 0,
  winner_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  loser_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  scheduled_time timestamptz,
  venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  publication_status text NOT NULL DEFAULT 'draft' CHECK (publication_status IN ('draft', 'published')),
  status text NOT NULL CHECK (status IN ('scheduled', 'ongoing', 'completed', 'postponed', 'cancelled')) DEFAULT 'scheduled',
  cancellation_reason text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for schedule conflict detection and calendar views
CREATE INDEX idx_matches_venue_conflict ON public.matches (venue_id, scheduled_time)
  WHERE status NOT IN ('completed', 'cancelled');
CREATE INDEX idx_matches_team_a_conflict ON public.matches (team_a_id, scheduled_time)
  WHERE status NOT IN ('completed', 'cancelled');
CREATE INDEX idx_matches_team_b_conflict ON public.matches (team_b_id, scheduled_time)
  WHERE status NOT IN ('completed', 'cancelled');

-- 7. Match Schedule History (Preserves schedule changes and postponements)
CREATE TABLE public.match_schedule_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  previous_scheduled_time timestamptz,
  new_scheduled_time timestamptz,
  previous_venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  new_venue_id uuid REFERENCES public.venues(id) ON DELETE SET NULL,
  reason text,
  changed_by uuid NOT NULL REFERENCES public.admin_profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Individual Game Scores within a Match Series
CREATE TABLE public.match_games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_number integer NOT NULL DEFAULT 1,
  team_a_score integer NOT NULL DEFAULT 0,
  team_b_score integer NOT NULL DEFAULT 0,
  winner_team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  status text NOT NULL CHECK (status IN ('scheduled', 'completed', 'postponed', 'cancelled')) DEFAULT 'scheduled',
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Score Correction Audit History
CREATE TABLE public.score_correction_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  game_id uuid REFERENCES public.match_games(id) ON DELETE SET NULL,
  game_number integer NOT NULL,
  previous_team_a_score integer NOT NULL,
  previous_team_b_score integer NOT NULL,
  updated_team_a_score integer NOT NULL,
  updated_team_b_score integer NOT NULL,
  corrected_by uuid NOT NULL REFERENCES public.admin_profiles(id),
  admin_name text NOT NULL,
  reason text,
  corrected_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Standings Table (Round Robin & League)
CREATE TABLE public.standings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  matches_played integer NOT NULL DEFAULT 0,
  wins integer NOT NULL DEFAULT 0,
  losses integer NOT NULL DEFAULT 0,
  points integer NOT NULL DEFAULT 0,
  points_for integer NOT NULL DEFAULT 0,
  points_against integer NOT NULL DEFAULT 0,
  point_differential integer NOT NULL DEFAULT 0,
  rank integer,
  is_qualified boolean NOT NULL DEFAULT false,
  is_eliminated boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tournament_id, team_id)
);

-- 11. Tournament Awards & Champions
CREATE TABLE public.tournament_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id uuid NOT NULL REFERENCES public.tournaments(id) ON DELETE CASCADE,
  title text NOT NULL, -- 'Champion', 'Runner-up', '3rd Place', 'MVP', etc.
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

-- 13. System Backup Snapshots Metadata
CREATE TABLE public.system_backups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE CASCADE,
  admin_name text NOT NULL,
  backup_type text NOT NULL DEFAULT 'manual_json', -- 'manual_json', 'csv_bundle'
  records_count jsonb NOT NULL, -- {"events": 12, "tournaments": 4, "matches": 32}
  file_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. 25-Day Automated Cleanup Stored Function
CREATE OR REPLACE FUNCTION public.cleanup_expired_records_25_days()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cutoff timestamptz := now() - INTERVAL '25 days';
BEGIN
  -- Delete completed events older than 25 days
  DELETE FROM public.events
  WHERE status = 'completed' AND completed_at < v_cutoff;

  -- Delete completed tournaments older than 25 days (cascades to teams, matches, standings, awards)
  DELETE FROM public.tournaments
  WHERE status = 'completed' AND completed_at < v_cutoff;

  -- Delete activity logs older than 25 days
  DELETE FROM public.admin_activity_logs
  WHERE created_at < v_cutoff;
END;
$$;
```

---

## 8. Development Guidelines & Core Invariants

All development must comply with the following principles:

1. **Understand Requirements First**: Fully grasp the Magsaysay City specifications before authoring any code.
2. **Draft / Publish Strictness**:
   - Draft records (`publication_status = 'draft'`) must **NEVER** leak to public API responses, public search results, or public calendar views.
   - Public visitors only ever see `published` records.
3. **Schedule Conflict Checking**:
   - Implement conflict queries before committing match or event schedules (check both venue availability and team availability).
   - Require explicit Admin acknowledgement if a conflict is detected.
4. **Postponed and Cancelled Integrity**:
   - Postponed and cancelled matches must never be counted as completed.
   - They must never award points or be counted in matches played.
   - Rescheduling postponed games must record previous schedule history in `match_schedule_history`.
5. **Score Corrections Recalculate Standings**:
   - Any score edit in `score_correction_history` must immediately re-execute the standings calculation engine for that tournament.
6. **Duplicate Team Warning**:
   - Never automatically merge teams when a duplicate name is detected. Warn the admin clearly and allow manual confirmation.
7. **Free-Tier Backup Architecture**:
   - Design backup/export around lightweight JSON/CSV bundles exportable from the browser/API without relying on expensive cloud backup add-ons.
8. **End-to-End Responsive Design**:
   - Test and ensure every screen (desktop, tablet, mobile phone 360px+) renders with fluid layouts, horizontal scroll for wide tables/brackets, and accessible touch targets.
9. **No Team Performance Statistics**:
   - Do NOT build team analytics, player statistics, or performance trend dashboards. Maintain standard standings tables only.
10. **Relational Data Integrity**: Use proper foreign keys, `ON DELETE CASCADE` or `SET NULL` constraints, unique constraints, and check constraints to prevent orphaned records.
11. **Secure Authentication & RLS**:
   - Supabase Auth handles Admin logins.
   - Public visitors have read-only access (`SELECT`) to published events, tournaments, teams, matches, brackets, standings, and venues.
   - Only authenticated, non-locked administrators (`is_active = true AND is_locked = false`) have write privileges (`INSERT`, `UPDATE`, `DELETE`).
12. **Safe Automated Deletion**: The 25-day retention job must explicitly protect `upcoming` and `ongoing` records and never delete Admin accounts.
13. **Sequential Module Testing**: Thoroughly test each module before progressing to the next.
14. **Minimal Dependencies**: Keep bundle size lightweight and avoid unnecessary dependencies to optimize Vercel free-tier performance.

---

## 9. Updated 13-Stage Development Sequence

Future implementation of the Magsaysay City system must strictly follow this updated 13-stage sequence:

```
Stage 01: Project Setup & PostgreSQL Database Migration Schema
   │      - Tables, constraints, publication_status enums, schedule conflict indexes, and backup metadata.
   │
Stage 02: Supabase Admin Authentication, Account Management & Security
   │      - Equal-privilege admin accounts, 15-attempt brute-force lockout, peer-admin unlock workflow.
   │
Stage 03: Administrator Dashboard Overview & Day 20 Warning Banner
   │      - Operational summary cards, pending score count, conflict alerts, Day 20 verbatim warning banner.
   │
Stage 04: Community Events Management & Draft/Publish Workflow
   │      - Event CRUD, poster uploads, Draft/Publish toggles, upcoming vs. completed filtering.
   │
Stage 05: Tournament Management & Duplicate Team Detection
   │      - Tournament setup (Round Robin, League, Single/Double Elimination), team registration,
   │      - Duplicate team detection warning (no auto-merge), qualification slot configuration.
   │
Stage 06: Tournament Bracket Generation (Single & Double Elimination Trees)
   │      - Automated bracket generation, seeding, Upper/Lower bracket routing, mobile touch-pan/zoom.
   │
Stage 07: Game Scheduling, Schedule Conflict Detection & Printable Match Sheets
   │      - Match scheduling with automated venue/team conflict validation,
   │      - Postponed & cancelled match statuses, schedule history preservation,
   │      - Printable official match sheets (pre-match scoring sheets & post-match summaries).
   │
Stage 08: Final Scoring Submission, Score Corrections & Standings Calculation Engine
   │      - Post-game final score submission (no live scoring), score correction audit history,
   │      - Automated standings calculation (filtering out postponed/cancelled games),
   │      - Real-time standings update on score corrections.
   │
Stage 09: Interactive Venue Maps (Leaflet + OpenStreetMap)
   │      - Venue markers across Magsaysay City, schedule popups, directions links (no participant GPS).
   │
Stage 10: Public Information Portal, Calendar View & Public Search/Filters
   │      - Accountless, responsive portal (mobile/tablet/desktop),
   │      - Interactive Calendar view (monthly, weekly, daily toggles for published events/matches),
   │      - Public search bar and multi-faceted filters (strictly excluding draft records).
   │
Stage 11: Reports & Analytics Export Engine
   │      - Admin summary reports for events, tournaments, teams, match results, brackets, and standings,
   │      - Export engines for Excel (.xlsx), CSV (.csv), and PDF (.pdf).
   │
Stage 12: 25-Day Retention Safeguards, Data Backup & Restoration
   │      - Automated 25-day cascade cleanup for completed records,
   │      - Day 20 verbatim dashboard reminder,
   │      - One-click JSON/CSV data backup download and structured restoration workflow.
   │
Stage 13: End-to-End Testing, Mobile Responsive Audits & Vercel Deployment
   │      - Comprehensive UI/UX mobile responsiveness audit (360px+ to 4K),
   │      - Security policy audits, free-tier load verification, and production Vercel deployment.
```

---

## 10. Unresolved Requirements & Known Trade-offs

The following items are documented transparently for future administrative clarification:

1. **Permanent Tournament History Preservation & Event Retention Policy**:
   - *Approved Specification*: Completed tournament records (tournament details, participating teams, final brackets, match results, final standings, and award recipients) are **preserved permanently** and are never purged. The 25-day retention policy and Day-20 reminder notice apply strictly to non-permanent system records, specifically completed community events (`public.events`), event poster storage assets (`event-posters`), and activity logs (`public.admin_activity_logs`). Direct or routine deletion of completed tournaments is blocked at the database level.
2. **Elimination Bracket Seeding Methodology**:
   - *Decision Needed*: Whether bracket generation should support standard seeded pairing (Seed 1 vs. Seed 8, Seed 2 vs. Seed 7), random draw, or manual admin drag-and-drop placement.
   - *Working Default*: Default to standard seeding based on team entry order or league standings rank, with manual admin adjustment supported.
3. **Standings Tiebreaker Precedence**:
   - *Decision Needed*: When two or more teams tie in points and win-loss records, the exact tiebreaker sequence (Head-to-head match result → Point differential → Total points scored → Coin toss) must be formally approved per sport.
4. **Double Elimination Grand Finals Reset**:
   - *Working Default*: In double elimination, if the Winner of the Lower Bracket defeats the Winner of the Upper Bracket in the Grand Finals, an additional deciding game ("Bracket Reset") must be played. This standard rule is codified into the bracket logic.

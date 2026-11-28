# Magsaysay City — Agent Skills

This directory contains the project-specific Agent Skill for the **Magsaysay City – Events & Tournament Management System**.

## Active Development Skill

- **Name**: `magsaysay-city-development`
- **Location**: [`.agents/skills/magsaysay-city-development/SKILL.md`](./magsaysay-city-development/SKILL.md)
- **Scope & Features**:
  - Community Events & Sports Tournaments (Round Robin, League, Single and Double Elimination)
  - Elimination Brackets with Series Scoring (Best of 1, 3, 5, 7, custom)
  - Game Scheduling & Post-Game Final Scoring
  - Standings & Qualification Slot Calculations
  - Interactive Venue Maps (Leaflet + OpenStreetMap)
  - Reports & Analytics (.xlsx, .csv, .pdf)
  - 25-Day Automated Retention Policy & Day 20 Verbatim Warning
  - **10 Approved Additional Operational Features**:
    1. **Calendar View** (Month, week, day view of published events and matches)
    2. **Printable Match Sheets** (Official pre-match scorer sheets and post-match summaries)
    3. **Public Search & Multi-Faceted Filters** (Search published records by keyword, category, date, venue, status)
    4. **Admin Dashboard Overview** (Operational KPI summary cards and quick shortcuts)
    5. **Schedule Conflict Detection** (Automated checks for venue double-booking and team overlap)
    6. **Postponed & Cancelled Game Statuses** (Excluded from completed games/standings, preserves schedule history)
    7. **Data Backup & Restoration** (Free-tier compliant JSON/CSV snapshot export and structured restore)
    8. **Responsive Design** (End-to-end fluid layout across mobile 360px+, tablets, and desktop)
    9. **Duplicate Team Detection** (Case-insensitive team duplicate warnings without automatic merging)
    10. **Draft & Publish Workflow** (Draft records hidden from public; only published items visible/searchable)

## Antigravity and Agent Invocation
- In Antigravity, this skill activates automatically when working on tasks related to events, sports tournaments, brackets, match schedules, standings, venue maps, or admin scoring workflows for Magsaysay City.
- It can also be explicitly invoked by referencing `.agents/skills/magsaysay-city-development/SKILL.md`.

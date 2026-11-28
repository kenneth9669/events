import React, { useEffect, useState } from 'react';
import {
  fetchDashboardData,
  exportExpiringRecordsJson,
  exportExpiringRecordsCsv,
  type DashboardData,
} from '../../lib/dashboard-service';
import { DAY_20_REMINDER_MESSAGE } from '../../lib/retention';
import { Card, CardHeader, CardTitle } from '../ui/Card';
import { Button } from '../ui/Button';
import { StatusBadge } from '../ui/Badge';
import { LoadingState } from '../ui/LoadingState';
import { ErrorState } from '../ui/ErrorState';
import { EmptyState } from '../ui/EmptyState';
import {
  Calendar,
  Trophy,
  Clock,
  AlertTriangle,
  Flame,
  Archive,
  Download,
  Database,
  RefreshCw,
  MapPin,
  ShieldCheck,
  Activity,
  FileBarChart,
} from 'lucide-react';

export interface AdminDashboardOverviewProps {
  onNavigate?: (path: string) => void;
}

export const AdminDashboardOverview: React.FC<AdminDashboardOverviewProps> = ({ onNavigate }) => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());

  const loadData = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await fetchDashboardData();
      setData(result);
    } catch (err: unknown) {
      setErrorMessage((err as Error).message || 'Failed to load dashboard operational datasets.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    const handleEventsUpdated = () => {
      loadData();
    };
    window.addEventListener('magsaysay:events-updated', handleEventsUpdated);

    return () => {
      clearInterval(timer);
      window.removeEventListener('magsaysay:events-updated', handleEventsUpdated);
    };
  }, []);

  if (isLoading) {
    return (
      <div className="py-12">
        <LoadingState message="Aggregating Magsaysay operational dashboard metrics..." />
      </div>
    );
  }

  if (errorMessage && !data) {
    return (
      <div className="py-6">
        <ErrorState
          badge="DASHBOARD ERROR"
          message={errorMessage}
          retryAction={loadData}
        />
      </div>
    );
  }

  if (!data) return null;

  const { metrics, pendingScoreMatches, detectedConflicts, upcomingActivities, recentActivity, isUsingFixtures } = data;

  return (
    <div className="space-y-6 animate-in fade-in duration-100">
      {/* 1. Header & Operational Context */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2">
            <span className="micro-label text-[10px] text-[var(--primary-accent)] bg-[var(--surface-elevated)] px-2 py-0.5 rounded-[4px] border border-[var(--border)]">
              ADMINISTRATIVE OVERVIEW
            </span>
            <span className="micro-label text-[10px] text-[var(--text-muted)]">
              STAGE 03
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading text-[var(--text-primary)] mt-1.5 tracking-tight">
            Magsaysay Operations Dashboard
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Real-time status for community events, sports tournaments, matches, and retention lifecycles.
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-auto">
          <div className="text-right hidden sm:block font-mono tabular-nums text-xs">
            <div className="font-semibold text-[var(--text-primary)]">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">
              {currentTime.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </div>
          {onNavigate && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('/admin/reports')}
              title="Open Reports & Analytics Engine"
            >
              <FileBarChart className="w-3.5 h-3.5 text-[var(--primary-accent)]" />
              <span className="hidden sm:inline">Reports & Analytics</span>
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={loadData}
            aria-label="Refresh operational metrics"
            title="Refresh dashboard metrics"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      {/* Development Fixture Banner */}
      {isUsingFixtures && (
        <div className="p-3 bg-[var(--surface)] border border-[var(--border)] rounded-[4px] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[var(--primary-accent)] shrink-0" />
            <span>
              <strong>Development Fixture Mode:</strong> Displaying representative local operational metrics (cloud database offline or unconfigured).
            </span>
          </div>
          <span className="micro-label text-[10px] text-[var(--primary-accent)] bg-[var(--surface-elevated)] px-2 py-0.5 rounded-[4px] border border-[var(--border)] self-start sm:self-auto">
            DEV ONLY
          </span>
        </div>
      )}

      {/* 2. Mandatory Day-20 Retention Warning Banner */}
      {metrics.retention.recordsExpiring.length > 0 && (
        <div className={`p-4 sm:p-5 rounded-[4px] shadow-xs space-y-3 border ${
          metrics.retention.overdueCleanupActive
            ? 'bg-amber-500/15 border-amber-600/50'
            : 'bg-amber-500/10 border-amber-500/40'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Flame className="w-5 h-5 text-amber-500 shrink-0 mt-0.5 animate-pulse" />
              <div>
                <div className="micro-label text-amber-600 dark:text-amber-400 font-bold tracking-[0.08em] mb-1">
                  25-DAY RETENTION COMPLIANCE &bull; DAY 20 DOWNLOAD NOTICE
                </div>
                {/* VERBATIM MESSAGE PRESERVED AS REQUIRED */}
                <p className="text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200 leading-relaxed font-sans">
                  &ldquo;{DAY_20_REMINDER_MESSAGE}&rdquo;
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-1">
                  {metrics.retention.expiringCount} completed record(s) are eligible for download before permanent server deletion.
                  {metrics.retention.overdueCleanupActive && ' (Contains records past Day 25 awaiting scheduled purge).'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => exportExpiringRecordsJson(metrics.retention.recordsExpiring)}
                className="bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] hover:border-amber-500"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => exportExpiringRecordsCsv(metrics.retention.recordsExpiring)}
                className="bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] hover:border-amber-500"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </Button>
            </div>
          </div>

          {/* Expiring records summary pills */}
          <div className="pt-2 border-t border-amber-500/20 flex items-center gap-2 flex-wrap">
            <span className="micro-label text-[10px] text-amber-700 dark:text-amber-300">EXPIRING RECORDS:</span>
            {metrics.retention.recordsExpiring.map((rec) => (
              <span
                key={rec.id}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] bg-[var(--surface-elevated)] text-[var(--text-primary)] border ${
                  rec.retention.isOverdueCleanup
                    ? 'border-red-500/50 bg-red-500/5'
                    : 'border-amber-500/30'
                }`}
              >
                <span className="font-medium truncate max-w-[180px]">{rec.title}</span>
                {rec.retention.isOverdueCleanup ? (
                  <span className="micro-label text-[9px] text-red-600 dark:text-red-400 font-mono tabular-nums font-bold">
                    OVERDUE ({rec.retention.daysSinceCompletion}d)
                  </span>
                ) : (
                  <span className="micro-label text-[9px] text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                    {rec.retention.daysRemainingBeforePurge}d left
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 3. Swiss Grid 6-Card KPI Scorecard Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* Card 1: Community Events */}
        <Card>
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="micro-label text-[var(--text-muted)]">EVENTS CONDUCTED</span>
            <Calendar className="w-4 h-4 text-[var(--accent-event)]" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {metrics.events.total}
            </div>
            <div className="micro-label text-[10px] text-[var(--text-muted)] space-x-1 font-mono tabular-nums">
              <span className="text-[var(--primary-accent)] font-bold">{metrics.events.published} PUB</span>
              <span>/</span>
              <span>{metrics.events.draft} DRAFT</span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span>{metrics.events.ongoing} Ongoing</span>
              <span>&bull;</span>
              <span>{metrics.events.upcoming} Upcoming</span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/admin/events')}
                className="text-[10px] text-[var(--primary-accent)] hover:underline cursor-pointer font-medium"
              >
                Manage &rarr;
              </button>
            )}
          </div>
        </Card>

        {/* Card 2: Sports & Esports Tournaments */}
        <Card>
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="micro-label text-[var(--text-muted)]">ACTIVE TOURNAMENTS</span>
            <Trophy className="w-4 h-4 text-[var(--accent-sports)]" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {metrics.tournaments.ongoing}
            </div>
            <div className="micro-label text-[10px] text-[var(--text-muted)] space-x-1 font-mono tabular-nums">
              <span>{metrics.tournaments.total} TOTAL</span>
              <span>/</span>
              <span>{metrics.tournaments.draft} DRAFT</span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2 flex items-center justify-between">
            <span>{metrics.tournaments.upcoming} Scheduled Upcoming</span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('/admin/tournaments')}
                className="text-[10px] text-[var(--primary-accent)] hover:underline cursor-pointer font-medium"
              >
                Manage &rarr;
              </button>
            )}
          </div>
        </Card>

        {/* Card 3: Matches Scheduled Today & Week */}
        <Card>
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="micro-label text-[var(--text-muted)]">MATCHES SCHEDULED</span>
            <Clock className="w-4 h-4 text-[var(--primary-accent)]" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {metrics.matches.scheduledToday}
            </div>
            <div className="micro-label text-[10px] text-[var(--text-muted)] font-mono tabular-nums">
              <span>{metrics.matches.scheduledThisWeek} THIS WEEK</span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2">
            Total match fixtures registered: <span className="font-mono tabular-nums">{metrics.matches.total}</span>
          </div>
        </Card>

        {/* Card 4: Pending Score Submissions */}
        <Card
          className={
            metrics.matches.pendingScoreSubmission > 0
              ? 'border-amber-500/50 bg-amber-500/5'
              : ''
          }
        >
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="micro-label text-[var(--text-muted)]">PENDING FINAL SCORES</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                metrics.matches.pendingScoreSubmission > 0
                  ? 'text-amber-500'
                  : 'text-[var(--text-muted)]'
              }`}
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                metrics.matches.pendingScoreSubmission > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {metrics.matches.pendingScoreSubmission}
            </div>
            <span className="micro-label text-[10px] text-[var(--text-muted)]">
              {metrics.matches.pendingScoreSubmission > 0 ? 'ACTION REQUIRED' : 'UP TO DATE'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2">
            {metrics.matches.pendingScoreSubmission > 0
              ? 'Games concluded or ongoing awaiting administrative score verification.'
              : 'All completed matches have verified score records.'}
          </div>
        </Card>

        {/* Card 5: Schedule Conflicts */}
        <Card
          className={
            metrics.conflicts.total > 0
              ? 'border-red-500/50 bg-red-500/5'
              : ''
          }
        >
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="micro-label text-[var(--text-muted)]">SCHEDULE CONFLICTS</span>
            <AlertTriangle
              className={`w-4 h-4 ${
                metrics.conflicts.total > 0 ? 'text-red-500' : 'text-emerald-500'
              }`}
            />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                metrics.conflicts.total > 0 ? 'text-red-500' : 'text-[var(--text-primary)]'
              }`}
            >
              {metrics.conflicts.total}
            </div>
            <span className="micro-label text-[10px] text-[var(--text-muted)]">
              {metrics.conflicts.total > 0 ? 'OVERLAPS DETECTED' : 'ZERO CONFLICTS'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2">
            {metrics.conflicts.total > 0
              ? `${metrics.conflicts.venueConflicts} venue overlap(s), ${metrics.conflicts.teamConflicts} team overlap(s).`
              : 'All venues and team schedules are verified clean.'}
          </div>
        </Card>

        {/* Card 6: 25-Day Retention Safeguards */}
        <Card>
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
            <span className="micro-label text-[var(--text-muted)]">25-DAY RETENTION STATUS</span>
            <Archive className="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <div className="text-2xl font-bold font-mono tabular-nums text-[var(--text-primary)]">
              {metrics.retention.totalCompleted}
            </div>
            <span className="micro-label text-[10px] text-[var(--text-muted)]">
              {metrics.retention.overdueCleanupActive
                ? 'OVERDUE CLEANUP'
                : metrics.retention.day20WarningActive
                ? 'PURGE INCOMING'
                : 'COMPLIANT'}
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2">
            Automated Day-25 server-side cascade cleanup runs daily at 03:00 UTC.
          </div>
        </Card>
      </div>

      {/* 4. Operations Grid: Pending Scores & Schedule Conflicts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Section 4A: Pending Final Score Submissions */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <div>
              <CardTitle>Pending Score Submissions</CardTitle>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Matches awaiting post-game administrative score submission (No live scoring).
              </p>
            </div>
            <span className="micro-label text-[10px] px-2 py-0.5 rounded-[4px] border border-[var(--border)] bg-[var(--surface-elevated)] font-mono tabular-nums">
              {pendingScoreMatches.length} PENDING
            </span>
          </CardHeader>

          {pendingScoreMatches.length === 0 ? (
            <EmptyState
              title="All Matches Up to Date"
              description="There are currently no games awaiting score recording or verification."
              badge="STATUS: CLEAN"
            />
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {pendingScoreMatches.map((m) => (
                <div
                  key={m.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[var(--surface-elevated)]/50 px-2 rounded-[4px] transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="micro-label text-[9px] text-[var(--text-muted)]">
                        {m.tournaments?.sport_type || 'Match'} &bull; Round {m.round_number} (M#{m.match_number})
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <div className="text-xs font-bold text-[var(--text-primary)]">
                      {m.team_a?.name || 'TBD'} vs {m.team_b?.name || 'TBD'}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] mt-1 font-mono tabular-nums">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {m.scheduled_time
                          ? new Date(m.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Unscheduled'}
                      </span>
                      {m.venues?.name && (
                        <span className="flex items-center gap-1 font-sans">
                          <MapPin className="w-3 h-3" />
                          {m.venues.name}
                        </span>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="self-end sm:self-center shrink-0 border-[var(--primary-accent)] text-[var(--primary-accent)]"
                    onClick={() => {
                      if (onNavigate) {
                        onNavigate('/admin/schedules');
                      } else {
                        window.location.hash = '#admin/schedules';
                      }
                    }}
                  >
                    Enter Scores &rarr;
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Section 4B: Schedule Conflict Alerts */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <div>
              <CardTitle>Schedule Conflict Alerts</CardTitle>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Automated detection of overlapping venue reservations and team double-bookings.
              </p>
            </div>
            <span
              className={`micro-label text-[10px] px-2 py-0.5 rounded-[4px] border font-mono tabular-nums ${
                detectedConflicts.length > 0
                  ? 'bg-red-500/10 text-red-500 border-red-500/30'
                  : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] border-[var(--border)]'
              }`}
            >
              {detectedConflicts.length} CONFLICTS
            </span>
          </CardHeader>

          {detectedConflicts.length === 0 ? (
            <EmptyState
              title="Zero Conflicts Detected"
              description="No overlapping court reservations or team scheduling conflicts exist in active records."
              badge="STATUS: VERIFIED"
            />
          ) : (
            <div className="space-y-3">
              {detectedConflicts.map((c) => (
                <div
                  key={c.id}
                  className="p-3 bg-red-500/10 border border-red-500/30 rounded-[4px] text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="micro-label text-[9px] text-red-600 dark:text-red-400 font-bold">
                      {c.conflictType === 'VENUE_OVERLAP' ? 'VENUE DOUBLE-BOOKING' : 'TEAM OVERLAP'}
                    </span>
                    <span className="micro-label text-[9px] text-red-700 bg-red-100 dark:bg-red-950 px-1.5 py-0.2 rounded">
                      UNRESOLVED
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-primary)] font-medium leading-relaxed">
                    {c.description}
                  </p>
                  <div className="text-[11px] text-[var(--text-muted)] font-mono tabular-nums flex items-center justify-between pt-1 border-t border-red-500/20">
                    <span>
                      Start: {c.startA.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>
                      End: {c.endA.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 5. Upcoming Administrative Agenda & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Section 5A: Upcoming Activities Timeline (2 Cols) */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader className="flex items-center justify-between">
              <div>
                <CardTitle>Upcoming Operational Activities</CardTitle>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Chronological schedule of upcoming published and draft events, tournaments, and matches.
                </p>
              </div>
              <Calendar className="w-4 h-4 text-[var(--text-muted)]" />
            </CardHeader>

            {upcomingActivities.length === 0 ? (
              <EmptyState
                title="No Upcoming Activities"
                description="No upcoming events or tournament matches are currently scheduled."
              />
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {upcomingActivities.map((act) => (
                  <div
                    key={act.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-[var(--surface-elevated)]/40 px-2 rounded-[4px] transition-colors"
                  >
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] text-center font-mono tabular-nums min-w-[50px] shrink-0">
                        <div className="micro-label text-[9px] text-[var(--text-muted)]">
                          {act.date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
                        </div>
                        <div className="font-bold text-sm leading-none mt-0.5">
                          {act.date.getDate()}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className="micro-label text-[9px] text-[var(--text-muted)]">
                            {act.type.toUpperCase()} &bull; {act.categoryOrSport}
                          </span>
                          <StatusBadge status={act.status} />
                          {act.publicationStatus === 'draft' && (
                            <span className="micro-label text-[9px] bg-amber-500/10 text-amber-600 border border-amber-500/20 px-1 py-0.2 rounded-[4px]">
                              DRAFT
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-[var(--text-primary)]">
                          {act.title}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] mt-1">
                          <span className="flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                            {act.timeLabel}
                          </span>
                          {act.venueName && (
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[var(--text-muted)]" />
                              {act.venueName}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Section 5B: Recent Activity Audit Logs (1 Col) */}
        <div>
          <Card className="h-full flex flex-col">
            <CardHeader className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Admin Activity</CardTitle>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Audit log from admin_activity_logs.
                </p>
              </div>
              <Activity className="w-4 h-4 text-[var(--text-muted)]" />
            </CardHeader>

            {recentActivity.length === 0 ? (
              <EmptyState
                title="Zero Activity Logs"
                description="No recent administrative modifications recorded."
                badge="LOG: EMPTY"
              />
            ) : (
              <div className="divide-y divide-[var(--border)] flex-1 overflow-y-auto">
                {recentActivity.map((log) => (
                  <div key={log.id} className="py-2.5 px-1 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[var(--text-primary)] truncate max-w-[130px]">
                        {log.admin_name}
                      </span>
                      <span className="font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                        {new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="micro-label text-[9px] bg-[var(--surface-elevated)] border border-[var(--border)] px-1.5 py-0.2 rounded-[4px] text-[var(--primary-accent)]">
                        {log.action}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)] font-mono">
                        on {log.affected_record_type}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 mt-3 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Immutable Audit Trail
              </span>
              <span className="micro-label text-[9px]">25D PURGE</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

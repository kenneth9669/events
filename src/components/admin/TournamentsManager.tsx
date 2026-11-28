import React, { useState, useEffect, useMemo } from 'react';
import {
  Trophy, Plus, Search, RefreshCw, Eye, EyeOff, Edit2,
  Trash2, Users, AlertCircle, CheckCircle2, ChevronRight, Gamepad2, Activity, GitFork, Printer
} from 'lucide-react';
import {
  type Tournament,
  type TournamentFormData,
  fetchAdminTournaments,
  createTournament,
  updateTournament,
  deleteTournament,
  toggleTournamentPublication,
  getTournamentTeamCount,
  getDisciplineCategory
} from '../../lib/tournaments-service';
import { TournamentFormModal } from './TournamentFormModal';
import { TournamentActionConfirmModal, type TournamentActionType } from './TournamentActionConfirmModal';
import { TeamManagementModal } from './TeamManagementModal';
import { TournamentBracketModal } from './TournamentBracketModal';
import { TournamentStandingsModal } from './TournamentStandingsModal';
import { PrintableTournamentDocumentsModal } from './PrintableTournamentDocumentsModal';
import { resolveVenueInfo } from '../../lib/scheduling-service';

export const TournamentsManager: React.FC = () => {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [publicationFilter, setPublicationFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled'>('all');
  const [disciplineFilter, setDisciplineFilter] = useState<'all' | 'sports' | 'esports'>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | 'round_robin' | 'league' | 'single_elimination' | 'double_elimination'>('all');

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingTournament, setEditingTournament] = useState<Tournament | null>(null);

  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [actionType, setActionType] = useState<TournamentActionType | null>(null);
  const [targetTournament, setTargetTournament] = useState<Tournament | null>(null);
  const [isActionLoading, setIsActionLoading] = useState(false);

  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [teamTargetTournament, setTeamTargetTournament] = useState<Tournament | null>(null);

  const [bracketModalOpen, setBracketModalOpen] = useState(false);
  const [bracketTargetTournament, setBracketTargetTournament] = useState<Tournament | null>(null);

  const [standingsModalOpen, setStandingsModalOpen] = useState(false);
  const [standingsTargetTournament, setStandingsTargetTournament] = useState<Tournament | null>(null);

  const [printablesModalOpen, setPrintablesModalOpen] = useState(false);
  const [printablesTargetTournament, setPrintablesTargetTournament] = useState<Tournament | null>(null);

  const handleOpenPrintables = (t: Tournament) => {
    setPrintablesTargetTournament(t);
    setPrintablesModalOpen(true);
  };

  const handleOpenStandings = (t: Tournament) => {
    setStandingsTargetTournament(t);
    setStandingsModalOpen(true);
  };

  const loadTournaments = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchAdminTournaments();
      setTournaments(res.data);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load tournaments');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTournaments();
  }, []);

  const handleOpenCreate = () => {
    setEditingTournament(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (t: Tournament) => {
    setEditingTournament(t);
    setFormModalOpen(true);
  };

  const handleOpenAction = (t: Tournament, type: TournamentActionType) => {
    setTargetTournament(t);
    setActionType(type);
    setConfirmModalOpen(true);
  };

  const handleOpenTeams = (t: Tournament) => {
    setTeamTargetTournament(t);
    setTeamModalOpen(true);
  };

  const handleOpenBrackets = (t: Tournament) => {
    setBracketTargetTournament(t);
    setBracketModalOpen(true);
  };

  const handleExecuteAction = async () => {
    if (!targetTournament || !actionType) return;
    setIsActionLoading(true);
    setErrorMessage(null);
    try {
      if (actionType === 'delete') {
        await deleteTournament(targetTournament.id);
        setSuccessMessage(`Tournament "${targetTournament.title}" was deleted.`);
      } else if (actionType === 'publish') {
        await toggleTournamentPublication(targetTournament.id, 'published');
        setSuccessMessage(`Tournament "${targetTournament.title}" published to public calendar.`);
      } else if (actionType === 'unpublish') {
        await toggleTournamentPublication(targetTournament.id, 'draft');
        setSuccessMessage(`Tournament "${targetTournament.title}" moved to drafts.`);
      }
      setConfirmModalOpen(false);
      await loadTournaments();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setIsActionLoading(false);
    }
  };

  // Filtered tournaments
  const filteredTournaments = useMemo(() => {
    return tournaments.filter((t) => {
      // Search
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(query);
        const matchSport = t.sport_type.toLowerCase().includes(query);
        const matchVenue = t.venue_id ? t.venue_id.toLowerCase().includes(query) : false;
        if (!matchTitle && !matchSport && !matchVenue) return false;
      }

      // Publication
      if (publicationFilter !== 'all' && t.publication_status !== publicationFilter) {
        return false;
      }

      // Status
      if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }

      // Discipline
      const cat = getDisciplineCategory(t.sport_type);
      if (disciplineFilter === 'sports' && cat !== 'sports') return false;
      if (disciplineFilter === 'esports' && cat !== 'esports') return false;

      // Format
      if (formatFilter !== 'all' && t.format !== formatFilter) {
        return false;
      }

      return true;
    });
  }, [tournaments, searchQuery, publicationFilter, statusFilter, disciplineFilter, formatFilter]);

  // KPIs
  const stats = useMemo(() => {
    const total = tournaments.length;
    const published = tournaments.filter((t) => t.publication_status === 'published').length;
    const drafts = tournaments.filter((t) => t.publication_status === 'draft').length;
    const active = tournaments.filter((t) => t.status === 'ongoing' || t.status === 'upcoming').length;
    return { total, published, drafts, active };
  }, [tournaments]);

  return (
    <div className="space-y-6">
      {/* Title & Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--color-border)]">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-[var(--color-muted-text)] mb-1">
            <span>ADMINISTRATIVE PORTAL</span>
            <ChevronRight className="w-3 h-3" />
            <span className="text-[var(--color-primary-text)] font-semibold">STAGE 05</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-primary-text)] font-sans">
            Sports & Esports Tournaments
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-muted-text)]">
            Configure approved municipal tournaments, participating team rosters, formats, and publication states.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadTournaments}
            disabled={isLoading}
            className="p-2 border border-[var(--color-border)] rounded text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors"
            title="Refresh tournaments list"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={handleOpenCreate}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs sm:text-sm font-semibold transition-colors flex items-center gap-2 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Create Tournament</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      {successMessage && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="underline ml-4">Dismiss</button>
        </div>
      )}

      {errorMessage && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded flex items-center justify-between text-xs text-red-500">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button onClick={() => setErrorMessage(null)} className="underline ml-4">Dismiss</button>
        </div>
      )}

      {/* KPI Cards — Swiss Grid Scorecard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-[var(--color-elevated)] border border-[var(--color-border)] rounded">
          <div className="flex items-center justify-between text-xs text-[var(--color-muted-text)] uppercase font-mono mb-1">
            <span>Total Tournaments</span>
            <Trophy className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-[var(--color-primary-text)] font-mono">
            {stats.total}
          </div>
          <div className="text-[11px] text-[var(--color-muted-text)] mt-1">
            Configured in system
          </div>
        </div>

        <div className="p-4 bg-[var(--color-elevated)] border border-[var(--color-border)] rounded">
          <div className="flex items-center justify-between text-xs text-[var(--color-muted-text)] uppercase font-mono mb-1">
            <span>Published</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
            {stats.published}
          </div>
          <div className="text-[11px] text-[var(--color-muted-text)] mt-1">
            Visible on public calendar
          </div>
        </div>

        <div className="p-4 bg-[var(--color-elevated)] border border-[var(--color-border)] rounded">
          <div className="flex items-center justify-between text-xs text-[var(--color-muted-text)] uppercase font-mono mb-1">
            <span>Drafts</span>
            <EyeOff className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono">
            {stats.drafts}
          </div>
          <div className="text-[11px] text-[var(--color-muted-text)] mt-1">
            Hidden from public views
          </div>
        </div>

        <div className="p-4 bg-[var(--color-elevated)] border border-[var(--color-border)] rounded">
          <div className="flex items-center justify-between text-xs text-[var(--color-muted-text)] uppercase font-mono mb-1">
            <span>Active / Upcoming</span>
            <Activity className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 font-mono">
            {stats.active}
          </div>
          <div className="text-[11px] text-[var(--color-muted-text)] mt-1">
            Current tournament schedule
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="p-4 bg-[var(--color-surface)] border border-[var(--color-border)] rounded space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted-text)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, sport, or venue..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-[var(--color-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] placeholder-[var(--color-muted-text)] focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Publication Filter Pills */}
            <div className="flex items-center border border-[var(--color-border)] rounded p-0.5 bg-[var(--color-elevated)]">
              {(['all', 'published', 'draft'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPublicationFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded uppercase tracking-wider transition-colors ${
                    publicationFilter === tab
                      ? 'bg-blue-600 text-white'
                      : 'text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Discipline Filter */}
            <select
              value={disciplineFilter}
              onChange={(e) => setDisciplineFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs bg-[var(--color-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Disciplines</option>
              <option value="sports">Traditional Sports</option>
              <option value="esports">Esports</option>
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs bg-[var(--color-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            {/* Format Filter */}
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value as any)}
              className="px-2.5 py-1.5 text-xs bg-[var(--color-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="all">All Formats</option>
              <option value="round_robin">Round Robin</option>
              <option value="league">League</option>
              <option value="single_elimination">Single Elimination</option>
              <option value="double_elimination">Double Elimination</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tournaments List Table */}
      <div className="bg-[var(--color-elevated)] border border-[var(--color-border)] rounded overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-[var(--color-muted-text)]">
            Loading tournaments catalog...
          </div>
        ) : filteredTournaments.length === 0 ? (
          <div className="p-12 text-center">
            <Trophy className="w-10 h-10 text-[var(--color-muted-text)] mx-auto mb-3 opacity-40" />
            <h3 className="text-sm font-semibold text-[var(--color-primary-text)]">No tournaments found</h3>
            <p className="text-xs text-[var(--color-muted-text)] mt-1">
              {searchQuery || publicationFilter !== 'all' || statusFilter !== 'all'
                ? 'Try adjusting your search or filters.'
                : 'Click "Create Tournament" to add the first municipal tournament.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs min-w-[760px]">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-muted-text)] uppercase font-mono tracking-wider">
                  <th className="py-2 px-2.5">Tournament & Sport</th>
                  <th className="py-2 px-1.5">Format</th>
                  <th className="py-2 px-1.5">Dates</th>
                  <th className="py-2 px-1.5">Host Venue</th>
                  <th className="py-2 px-1.5">Teams</th>
                  <th className="py-2 px-1.5">Brackets</th>
                  <th className="py-2 px-1.5">Publication</th>
                  <th className="py-2 px-1.5">Status</th>
                  <th className="py-2 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {filteredTournaments.map((t) => {
                  const isCompleted = t.status === 'completed';
                  const isPublished = t.publication_status === 'published';

                  return (
                    <tr
                      key={t.id}
                      className="hover:bg-[var(--color-surface)]/60 transition-colors"
                      data-tournament-id={t.id}
                    >
                      {/* Title & Sport */}
                      <td className="py-2 px-2.5 max-w-[200px]">
                        <div className="flex items-center gap-1.5">
                          {getDisciplineCategory(t.sport_type) === 'esports' ? (
                            <span title="Esports">
                              <Gamepad2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                            </span>
                          ) : (
                            <span title="Traditional Sport">
                              <Trophy className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-[var(--color-primary-text)] truncate font-sans" title={t.title}>
                              {t.title}
                            </div>
                            <div className="text-[11px] text-[var(--color-muted-text)] font-mono truncate">
                              {t.sport_type} {getDisciplineCategory(t.sport_type) === 'esports' && '• Esports'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Format & Top-N Qualification */}
                      <td className="py-2 px-1.5 font-mono whitespace-nowrap">
                        <div className="font-semibold text-[var(--color-primary-text)]">
                          {t.format === 'round_robin' && 'Round Robin'}
                          {t.format === 'league' && 'League'}
                          {t.format === 'single_elimination' && 'Single Elim'}
                          {t.format === 'double_elimination' && 'Double Elim'}
                        </div>
                        <div className="text-[10px] text-[var(--color-muted-text)]">
                          {t.qualification_slots > 0
                            ? `Top-${t.qualification_slots} Adv`
                            : 'Standard'}
                        </div>
                      </td>

                      {/* Date Range */}
                      <td className="py-2 px-1.5 font-mono text-[var(--color-muted-text)] whitespace-nowrap text-[11px]">
                        <div>{t.start_date}</div>
                        {t.end_date && <div className="text-[10px]">to {t.end_date}</div>}
                      </td>

                      {/* Host Venue */}
                      <td className="py-2 px-1.5 font-mono text-[var(--color-primary-text)] max-w-[115px]">
                        <span className="truncate block text-[11px]" title={resolveVenueInfo(t.venue_id).name}>
                          {resolveVenueInfo(t.venue_id).name}
                        </span>
                      </td>

                      {/* Teams Count & Manage Button */}
                      <td className="py-2 px-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenTeams(t)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-blue-500 text-[var(--color-primary-text)] hover:text-blue-500 transition-colors font-mono cursor-pointer text-[11px]"
                          title="Manage participating teams"
                        >
                          <Users className="w-3 h-3" />
                          <span>{getTournamentTeamCount(t.id)} Teams</span>
                        </button>
                      </td>

                      {/* Brackets Button */}
                      <td className="py-2 px-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenBrackets(t)}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-purple-500 text-[var(--color-primary-text)] hover:text-purple-500 transition-colors font-mono cursor-pointer text-[11px]"
                          title="View and generate tournament brackets"
                        >
                          <GitFork className="w-3 h-3 text-purple-500" />
                          <span>Bracket</span>
                        </button>
                      </td>

                      {/* Publication Status */}
                      <td className="py-2 px-1.5 whitespace-nowrap">
                        {isPublished ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            PUB
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            DRAFT
                          </span>
                        )}
                      </td>

                      {/* Lifecycle Status */}
                      <td className="py-2 px-1.5 font-mono whitespace-nowrap">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider font-semibold ${
                          t.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                          t.status === 'upcoming' ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30' :
                          t.status === 'completed' ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                          'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30'
                        }`}>
                          {t.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-0.5">
                          {/* Standings Quick Action Button (Round Robin & League) */}
                          {(t.format === 'round_robin' || t.format === 'league') && (
                            <button
                              type="button"
                              onClick={() => handleOpenStandings(t)}
                              className="p-1 rounded text-[var(--color-muted-text)] hover:text-amber-500 hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                              title="View Round Robin / League Standings"
                            >
                              <Trophy className="w-3.5 h-3.5 text-amber-500" />
                            </button>
                          )}

                          {/* Brackets Quick Action Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenBrackets(t)}
                            className="p-1 rounded text-[var(--color-muted-text)] hover:text-purple-500 hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                            title="View and generate elimination brackets"
                          >
                            <GitFork className="w-3.5 h-3.5 text-purple-500" />
                          </button>

                          {/* Printable Tournament Records Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenPrintables(t)}
                            className="p-1 rounded text-[var(--color-muted-text)] hover:text-blue-600 hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                            title="Generate printable tournament records"
                          >
                            <Printer className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400 hover:text-blue-600" />
                          </button>

                          {/* Toggle Publication Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenAction(t, isPublished ? 'unpublish' : 'publish')}
                            className="p-1 rounded text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                            title={isPublished ? 'Unpublish to Draft' : 'Publish to Calendar'}
                          >
                            {isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(t)}
                            className="p-1 rounded text-[var(--color-muted-text)] hover:text-blue-500 hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
                            title="Edit tournament"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => handleOpenAction(t, 'delete')}
                            disabled={isCompleted}
                            className={`p-1 rounded transition-colors ${
                              isCompleted
                                ? 'text-zinc-400 opacity-40 cursor-not-allowed'
                                : 'text-[var(--color-muted-text)] hover:text-red-500 hover:bg-[var(--color-surface)] cursor-pointer'
                            }`}
                            title={isCompleted ? 'Completed tournaments cannot be deleted' : 'Delete tournament'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Tournament Form Modal (Create / Edit) */}
      <TournamentFormModal
        isOpen={formModalOpen}
        tournamentToEdit={editingTournament}
        onClose={() => setFormModalOpen(false)}
        onSave={async (formData: TournamentFormData) => {
          try {
            if (editingTournament) {
              const res = await updateTournament(editingTournament.id, formData);
              if (res.error) return { success: false, error: res.error };
              setSuccessMessage(`Tournament "${formData.title}" updated successfully.`);
            } else {
              const res = await createTournament(formData);
              if (res.error) return { success: false, error: res.error };
              setSuccessMessage(`New tournament "${formData.title}" created successfully.`);
            }
            await loadTournaments();
            return { success: true };
          } catch (err: unknown) {
            return { success: false, error: err instanceof Error ? err.message : 'Save failed' };
          }
        }}
      />

      {/* Action Confirmation Modal (Delete / Publish / Unpublish) */}
      <TournamentActionConfirmModal
        isOpen={confirmModalOpen}
        actionType={actionType}
        tournament={targetTournament}
        isLoading={isActionLoading}
        onConfirm={handleExecuteAction}
        onClose={() => setConfirmModalOpen(false)}
      />

      {/* Team Management Modal */}
      <TeamManagementModal
        isOpen={teamModalOpen}
        tournament={teamTargetTournament}
        onClose={() => setTeamModalOpen(false)}
        onTeamsUpdated={loadTournaments}
      />

      {/* Tournament Bracket Management Modal */}
      <TournamentBracketModal
        isOpen={bracketModalOpen}
        tournament={bracketTargetTournament}
        onClose={() => setBracketModalOpen(false)}
        onOpenTeams={handleOpenTeams}
      />

      {/* Tournament Standings Modal (Round Robin / League) */}
      <TournamentStandingsModal
        isOpen={standingsModalOpen}
        tournament={standingsTargetTournament}
        onClose={() => setStandingsModalOpen(false)}
      />

      {/* Printable Tournament Documents Modal */}
      <PrintableTournamentDocumentsModal
        isOpen={printablesModalOpen}
        tournament={printablesTargetTournament}
        onClose={() => setPrintablesModalOpen(false)}
      />
    </div>
  );
};

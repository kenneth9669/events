import React, { useState, useEffect } from 'react';
import {
  Search, Trophy, Gamepad2, Calendar, MapPin, Users, X, ChevronRight, AlertCircle, RefreshCw, Shield
} from 'lucide-react';
import { fetchPublicTournaments, type PublicTournamentItem } from '../../lib/public-portal-service';
import { PublicTournamentDetailModal } from './PublicTournamentDetailModal';

interface PublicTournamentsDirectoryProps {
  initialCategory?: 'all' | 'sports' | 'esports';
  initialSearchQuery?: string;
  onOpenTournamentModal?: (tournamentId: string) => void;
}

export const PublicTournamentsDirectory: React.FC<PublicTournamentsDirectoryProps> = ({
  initialCategory = 'all',
  initialSearchQuery = '',
}) => {
  const [tournaments, setTournaments] = useState<PublicTournamentItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'sports' | 'esports'>(initialCategory);
  const [selectedDiscipline, setSelectedDiscipline] = useState<string>('all');
  const [selectedFormat, setSelectedFormat] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'upcoming' | 'ongoing' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);

  useEffect(() => {
    if (initialSearchQuery !== undefined) {
      setSearchQuery(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  useEffect(() => {
    loadTournaments();
  }, [selectedCategory, selectedDiscipline, selectedFormat, selectedStatus, searchQuery]);

  const loadTournaments = async () => {
    setIsLoading(true);
    try {
      const data = await fetchPublicTournaments({
        category: selectedCategory,
        discipline: selectedDiscipline,
        format: selectedFormat,
        status: selectedStatus,
        searchQuery,
      });
      setTournaments(data);
    } catch (err) {
      console.error('Failed to load public tournaments:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadTournaments();
  };

  const handleClearFilters = () => {
    setSelectedCategory('all');
    setSelectedDiscipline('all');
    setSelectedFormat('all');
    setSelectedStatus('all');
    setSearchQuery('');
  };

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedDiscipline !== 'all' ||
    selectedFormat !== 'all' ||
    selectedStatus !== 'all' ||
    searchQuery.trim() !== '';

  const traditionalDisciplines = ['Basketball', 'Volleyball', 'Badminton', 'Football', 'Pickleball'];
  const esportsDisciplines = ['Mobile Legends: Bang Bang', 'Call of Duty: Mobile', 'PUBG Mobile', 'Blood Strike'];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10 font-sans">
      {/* Page Header */}
      <div className="mb-6 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-sports)]">
          <Trophy className="w-4 h-4" />
          <span>Magsaysay Competitive Championships</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading tracking-tight">
          Sports & Esports Tournaments
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-2xl">
          Official league brackets, round robin tables, team fixtures, and championship results for traditional sports and competitive esports.
        </p>
      </div>

      {/* Category Toggle Tabs */}
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 mb-4 font-mono text-xs">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('all');
            setSelectedDiscipline('all');
          }}
          className={`flex-1 sm:flex-initial text-center justify-center px-4 py-2 rounded font-semibold transition-colors cursor-pointer border ${
            selectedCategory === 'all'
              ? 'bg-[var(--primary-accent)] text-white border-[var(--primary-accent)] shadow-xs'
              : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
          }`}
        >
          All Competitions
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedCategory('sports');
            setSelectedDiscipline('all');
          }}
          className={`flex-1 sm:flex-initial text-center justify-center px-4 py-2 rounded font-semibold transition-colors cursor-pointer border flex items-center gap-1.5 ${
            selectedCategory === 'sports'
              ? 'bg-[var(--accent-sports)] text-white border-[var(--accent-sports)] shadow-xs'
              : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" />
          <span>Traditional Sports</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedCategory('esports');
            setSelectedDiscipline('all');
          }}
          className={`flex-1 sm:flex-initial text-center justify-center px-4 py-2 rounded font-semibold transition-colors cursor-pointer border flex items-center gap-1.5 ${
            selectedCategory === 'esports'
              ? 'bg-[var(--accent-esports)] text-white border-[var(--accent-esports)] shadow-xs'
              : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Gamepad2 className="w-3.5 h-3.5" />
          <span>Esports Disciplines</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] mb-6 space-y-4 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tournament title, discipline, team, or rules..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)] font-mono"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Discipline Dropdown */}
            <select
              value={selectedDiscipline}
              onChange={(e) => setSelectedDiscipline(e.target.value)}
              className="px-3 py-2 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] font-mono focus:outline-hidden focus:border-[var(--primary-accent)] cursor-pointer"
            >
              <option value="all">All Disciplines</option>
              {selectedCategory !== 'esports' && (
                <optgroup label="Traditional Sports">
                  {traditionalDisciplines.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </optgroup>
              )}
              {selectedCategory !== 'sports' && (
                <optgroup label="Esports">
                  {esportsDisciplines.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </optgroup>
              )}
            </select>

            {/* Format Dropdown */}
            <select
              value={selectedFormat}
              onChange={(e) => setSelectedFormat(e.target.value)}
              className="px-3 py-2 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] font-mono focus:outline-hidden focus:border-[var(--primary-accent)] cursor-pointer"
            >
              <option value="all">All Formats</option>
              <option value="single_elimination">Single Elimination</option>
              <option value="double_elimination">Double Elimination</option>
              <option value="round_robin">Round Robin</option>
              <option value="league">League</option>
            </select>

            {/* Status Dropdown */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              className="px-3 py-2 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] font-mono focus:outline-hidden focus:border-[var(--primary-accent)] cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
            </select>

            <button
              type="submit"
              className="px-4 py-2 rounded text-xs font-semibold bg-[var(--primary-accent)] text-white hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5 font-mono shadow-xs"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Apply</span>
            </button>
          </div>
        </form>

        {/* Active Filters Clear Action */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs font-mono">
            <div className="flex flex-wrap items-center gap-2 text-[var(--text-muted)]">
              <span>Active:</span>
              {selectedCategory !== 'all' && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)] capitalize">
                  {selectedCategory}
                </span>
              )}
              {selectedDiscipline !== 'all' && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  {selectedDiscipline}
                </span>
              )}
              {selectedFormat !== 'all' && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  {selectedFormat.replace('_', ' ')}
                </span>
              )}
              {selectedStatus !== 'all' && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)] capitalize">
                  {selectedStatus}
                </span>
              )}
              {searchQuery && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  "{searchQuery}"
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs text-[var(--primary-accent)] hover:underline cursor-pointer flex items-center gap-1 shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>

      {/* Tournaments Grid */}
      {isLoading ? (
        <div className="p-12 text-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--text-muted)]">
          Loading published tournaments...
        </div>
      ) : tournaments.length === 0 ? (
        <div className="p-12 text-center rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3 font-mono">
          <AlertCircle className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <div className="text-base font-bold text-[var(--text-primary)] font-heading">
            No Published Tournaments Found
          </div>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            {hasActiveFilters
              ? 'No tournaments match your current filter selection. Try selecting a different discipline or format.'
              : 'There are currently no published tournament championships.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-4 py-1.5 rounded text-xs font-semibold border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4.5">
          {tournaments.map((t) => {
            const isEsports = t.discipline_category === 'esports';
            const isCompleted = t.status === 'completed';

            const startDateFormatted = new Date(t.start_date).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <div
                key={t.id}
                onClick={() => {
                  setSelectedTournamentId(t.id);
                  setIsDetailOpen(true);
                }}
                className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary-accent)] transition-all flex flex-col justify-between overflow-hidden shadow-xs cursor-pointer hover:shadow-md"
              >
                <div className="p-3.5 sm:p-4 space-y-3">
                  {/* Discipline Badge & Status */}
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isEsports ? (
                        <span className="p-1 rounded bg-[var(--accent-esports)]/10 text-[var(--accent-esports)] border border-[var(--accent-esports)]/30 shrink-0">
                          <Gamepad2 className="w-3.5 h-3.5" />
                        </span>
                      ) : (
                        <span className="p-1 rounded bg-[var(--accent-sports)]/10 text-[var(--accent-sports)] border border-[var(--accent-sports)]/30 shrink-0">
                          <Trophy className="w-3.5 h-3.5" />
                        </span>
                      )}

                      <span className="font-bold uppercase tracking-wider text-[var(--text-primary)] truncate">
                        {t.sport_type}
                      </span>
                    </div>

                    <span className={`px-2 py-0.5 rounded font-bold uppercase shrink-0 ${
                      isCompleted ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                      t.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                      'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                    }`}>
                      {t.status}
                    </span>
                  </div>

                  {/* Title */}
                  <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] font-heading group-hover:text-[var(--primary-accent)] transition-colors line-clamp-2 leading-snug">
                    {t.title}
                  </h3>

                  {/* Champion Award callout if completed */}
                  {isCompleted && t.champion_team_name && (
                    <div className="p-2 sm:p-2.5 rounded-md border border-amber-500/30 bg-amber-500/10 flex items-center gap-2 text-xs font-mono">
                      <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-400">
                          Official Champion
                        </div>
                        <div className="font-bold text-[var(--text-primary)] truncate">
                          {t.champion_team_name}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Details Grid */}
                  <div className="space-y-1.5 text-xs font-mono text-[var(--text-muted)] pt-2 border-t border-[var(--border)]/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <Shield className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                      <span className="truncate">{t.format.replace('_', ' ').toUpperCase()}</span>
                      {t.qualification_slots > 0 && (
                        <span className="text-[10px] text-blue-500 shrink-0 font-medium">• Top {t.qualification_slots} Advance</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className="w-3.5 h-3.5 text-[var(--primary-accent)] shrink-0" />
                      <span className="truncate">Starts {startDateFormatted}</span>
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">{t.venue_name}</span>
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <Users className="w-3.5 h-3.5 text-[var(--accent-event)] shrink-0" />
                      <span className="truncate">{t.teams_count} Teams Registered</span>
                    </div>
                  </div>
                </div>

                {/* Footer Action */}
                <div className="px-3.5 sm:px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-[10px] sm:text-[11px] text-[var(--text-muted)] truncate min-w-0">
                    {t.format === 'round_robin' || t.format === 'league' ? 'Standings & Schedules' : 'Brackets & Scores'}
                  </span>
                  <div className="flex items-center gap-1 text-[var(--primary-accent)] font-semibold shrink-0 text-[11px] sm:text-xs group-hover:translate-x-0.5 transition-transform">
                    <span>View Championship</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tournament Details Modal */}
      <PublicTournamentDetailModal
        isOpen={isDetailOpen}
        tournamentId={selectedTournamentId}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedTournamentId(null);
        }}
      />
    </div>
  );
};

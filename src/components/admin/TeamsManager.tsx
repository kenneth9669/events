import React, { useState, useEffect, useMemo } from 'react';
import {
  Users, Search, Plus, Trophy, Gamepad2, AlertCircle, CheckCircle2,
  Edit2, Trash2, ShieldAlert, X, Save
} from 'lucide-react';
import {
  type TeamRow,
  type TournamentRow,
  getLocalTeamsStore,
  getLocalTournamentsStore,
  createTeam,
  updateTeam,
  deleteTeam,
  checkDuplicateTeamName,
  getDisciplineCategory
} from '../../lib/tournaments-service';
import { Button } from '../ui/Button';
import { DuplicateTeamAlertModal } from './DuplicateTeamAlertModal';

export const TeamsManager: React.FC = () => {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [tournaments, setTournaments] = useState<TournamentRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTournamentFilter, setSelectedTournamentFilter] = useState('all');
  const [selectedDisciplineFilter, setSelectedDisciplineFilter] = useState<'all' | 'sports' | 'esports'>('all');

  // Modal / Form state for Add / Edit
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<TeamRow | null>(null);
  const [formTournamentId, setFormTournamentId] = useState('');
  const [formName, setFormName] = useState('');
  const [formOrganization, setFormOrganization] = useState('');
  const [formLogoUrl, setFormLogoUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Duplicate Warning Modal state
  const [duplicateWarning, setDuplicateWarning] = useState<{
    isOpen: boolean;
    proposedName: string;
    existingName: string;
    isEdit: boolean;
  } | null>(null);

  // Delete Confirmation state
  const [teamToDelete, setTeamToDelete] = useState<TeamRow | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = () => {
    const tourns = getLocalTournamentsStore();
    const tms = getLocalTeamsStore();
    setTournaments(tourns);
    setTeams([...tms]);
    if (!formTournamentId && tourns.length > 0) {
      setFormTournamentId(tourns[0].id);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const tournsMap = useMemo(() => {
    return new Map(tournaments.map((t) => [t.id, t]));
  }, [tournaments]);

  // Filtered teams list
  const filteredTeams = useMemo(() => {
    return teams.filter((tm) => {
      // Tournament filter
      if (selectedTournamentFilter !== 'all' && tm.tournament_id !== selectedTournamentFilter) {
        return false;
      }
      // Discipline filter
      const tourn = tournsMap.get(tm.tournament_id);
      if (selectedDisciplineFilter !== 'all' && tourn) {
        const cat = getDisciplineCategory(tourn.sport_type);
        if (cat !== selectedDisciplineFilter) return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = tm.name.toLowerCase().includes(q);
        const matchesOrg = (tm.organization || '').toLowerCase().includes(q);
        const matchesTourn = tourn ? tourn.title.toLowerCase().includes(q) : false;
        if (!matchesName && !matchesOrg && !matchesTourn) return false;
      }
      return true;
    });
  }, [teams, selectedTournamentFilter, selectedDisciplineFilter, searchQuery, tournsMap]);

  const handleOpenAddModal = () => {
    setEditingTeam(null);
    setFormName('');
    setFormOrganization('');
    setFormLogoUrl('');
    setFormError(null);
    if (tournaments.length > 0 && !formTournamentId) {
      setFormTournamentId(tournaments[0].id);
    }
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (team: TeamRow) => {
    setEditingTeam(team);
    setFormTournamentId(team.tournament_id);
    setFormName(team.name);
    setFormOrganization(team.organization || '');
    setFormLogoUrl(team.logo_url || '');
    setFormError(null);
    setIsFormModalOpen(true);
  };

  const handleSaveTeam = async (bypassDuplicate = false) => {
    if (!formTournamentId) {
      setFormError('Please select a tournament.');
      return;
    }
    if (!formName.trim()) {
      setFormError('Team name is required.');
      return;
    }

    // Check duplicate team name in same tournament
    if (!bypassDuplicate) {
      const dup = checkDuplicateTeamName(formTournamentId, formName, editingTeam?.id);
      if (dup.isDuplicate && dup.matchedTeam) {
        setDuplicateWarning({
          isOpen: true,
          proposedName: formName.trim(),
          existingName: dup.matchedTeam.name,
          isEdit: !!editingTeam,
        });
        return;
      }
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      if (editingTeam) {
        const res = await updateTeam(
          editingTeam.id,
          {
            name: formName.trim(),
            organization: formOrganization.trim() || undefined,
            logo_url: formLogoUrl.trim() || undefined,
          },
          { allowDuplicate: bypassDuplicate }
        );
        if (res.error) {
          setFormError(res.error);
          return;
        }
        setSuccessMessage(`Team "${formName.trim()}" updated successfully.`);
      } else {
        const res = await createTeam(
          {
            tournament_id: formTournamentId,
            name: formName.trim(),
            organization: formOrganization.trim() || undefined,
            logo_url: formLogoUrl.trim() || undefined,
          },
          { allowDuplicate: bypassDuplicate }
        );
        if (res.error) {
          setFormError(res.error);
          return;
        }
        setSuccessMessage(`Team "${formName.trim()}" registered successfully.`);
      }

      setIsFormModalOpen(false);
      loadData();
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save team.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!teamToDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteTeam(teamToDelete.id);
      if (res.success) {
        setSuccessMessage(`Team "${teamToDelete.name}" deleted.`);
        setTeamToDelete(null);
        loadData();
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        alert(res.error || 'Failed to delete team.');
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Error deleting team.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Top Header Card */}
      <div className="p-3.5 sm:p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-[var(--text-primary)] font-heading font-bold text-lg sm:text-xl tracking-tight">
              <Users className="w-5 h-5 text-[var(--primary-accent)]" />
              <span>Team Directory</span>
            </h1>
            <p className="text-[var(--text-muted)] text-xs font-mono mt-0.5">
              Municipal participating teams registry and cross-tournament roster directory.
            </p>
          </div>

          <Button
            type="button"
            onClick={handleOpenAddModal}
            className="self-start sm:self-auto flex items-center gap-1.5 text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            <span>Register Team</span>
          </Button>
        </div>

        {/* Success Toast */}
        {successMessage && (
          <div className="mt-3 p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* KPI Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3 pt-3 border-t border-[var(--border)] font-mono text-xs">
          <div className="p-2 rounded bg-[var(--canvas)] border border-[var(--border)]">
            <div className="text-[10px] text-[var(--text-muted)] uppercase">Total Teams</div>
            <div className="text-lg font-bold text-[var(--text-primary)]">{teams.length}</div>
          </div>
          <div className="p-2 rounded bg-[var(--canvas)] border border-[var(--border)]">
            <div className="text-[10px] text-[var(--text-muted)] uppercase">Tournaments</div>
            <div className="text-lg font-bold text-[var(--text-primary)]">{tournaments.length}</div>
          </div>
          <div className="p-2 rounded bg-[var(--canvas)] border border-[var(--border)]">
            <div className="text-[10px] text-[var(--text-muted)] uppercase">Sports Teams</div>
            <div className="text-lg font-bold text-blue-600 dark:text-blue-400">
              {teams.filter((tm) => {
                const t = tournsMap.get(tm.tournament_id);
                return t ? getDisciplineCategory(t.sport_type) === 'sports' : false;
              }).length}
            </div>
          </div>
          <div className="p-2 rounded bg-[var(--canvas)] border border-[var(--border)]">
            <div className="text-[10px] text-[var(--text-muted)] uppercase">Esports Teams</div>
            <div className="text-lg font-bold text-purple-600 dark:text-purple-400">
              {teams.filter((tm) => {
                const t = tournsMap.get(tm.tournament_id);
                return t ? getDisciplineCategory(t.sport_type) === 'esports' : false;
              }).length}
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2 mt-3 pt-3 border-t border-[var(--border)] text-xs font-mono">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by team name, barangay/org, or tournament..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] text-xs focus:outline-hidden focus:border-[var(--primary-accent)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedTournamentFilter}
              onChange={(e) => setSelectedTournamentFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] text-xs cursor-pointer max-w-[200px] truncate"
              title="Filter by Tournament"
            >
              <option value="all">All Tournaments</option>
              {tournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            <select
              value={selectedDisciplineFilter}
              onChange={(e) => setSelectedDisciplineFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] text-xs cursor-pointer"
              title="Filter by Category"
            >
              <option value="all">All Categories</option>
              <option value="sports">Traditional Sports</option>
              <option value="esports">Esports</option>
            </select>
          </div>
        </div>
      </div>

      {/* Teams Table */}
      <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] shadow-xs">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse min-w-[720px]">
            <thead className="bg-[var(--canvas)] border-b border-[var(--border)] text-[var(--text-muted)] font-mono uppercase text-[11px] tracking-wider">
              <tr>
                <th className="py-2 px-3 w-10 text-center">#</th>
                <th className="py-2 px-3">Team / Competitor Name</th>
                <th className="py-2 px-3">Tournament Affiliation</th>
                <th className="py-2 px-3">Discipline</th>
                <th className="py-2 px-3">Barangay / Organization</th>
                <th className="py-2 px-3 text-center">Registration Date</th>
                <th className="py-2 px-3 text-center">Status</th>
                <th className="py-2 px-3 text-right w-24">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] font-mono">
              {filteredTeams.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-[var(--text-muted)] italic">
                    No teams found matching the selected filter criteria.
                  </td>
                </tr>
              ) : (
                filteredTeams.map((team, idx) => {
                  const tourn = tournsMap.get(team.tournament_id);
                  const isEsports = tourn ? getDisciplineCategory(tourn.sport_type) === 'esports' : false;

                  return (
                    <tr key={team.id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                      <td className="py-2 px-3 text-center text-[var(--text-muted)]">{idx + 1}</td>
                      <td className="py-2 px-3 font-semibold text-[var(--text-primary)] font-sans">
                        {team.name}
                      </td>
                      <td className="py-2 px-3 max-w-[200px] truncate text-[var(--text-primary)]" title={tourn?.title}>
                        {tourn ? tourn.title : 'Unassigned Tournament'}
                      </td>
                      <td className="py-2 px-3">
                        <span className="inline-flex items-center gap-1">
                          {isEsports ? (
                            <Gamepad2 className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          ) : (
                            <Trophy className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          )}
                          <span>{tourn ? tourn.sport_type : '—'}</span>
                        </span>
                      </td>
                      <td className="py-2 px-3 text-[var(--text-muted)]">
                        {team.organization || 'Representative on file'}
                      </td>
                      <td className="py-2 px-3 text-center text-[var(--text-muted)]">
                        {new Date(team.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                          Active
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(team)}
                            className="p-1 rounded text-[var(--text-muted)] hover:text-blue-500 hover:bg-[var(--canvas)] transition-colors cursor-pointer"
                            title="Edit Team"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTeamToDelete(team)}
                            className="p-1 rounded text-[var(--text-muted)] hover:text-red-500 hover:bg-[var(--canvas)] transition-colors cursor-pointer"
                            title="Delete Team"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Team Modal */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/70 backdrop-blur-xs">
          <div
            className="w-full max-w-md bg-[var(--surface)] text-[var(--text-primary)] rounded-lg shadow-2xl border border-[var(--border)] overflow-hidden font-sans"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--surface-elevated)]">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Users className="w-4 h-4 text-[var(--primary-accent)]" />
                <span>{editingTeam ? 'Edit Team Details' : 'Register New Team'}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveTeam(false);
              }}
              className="p-4 space-y-3 font-mono text-xs"
            >
              {formError && (
                <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Tournament Selection */}
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-muted)] uppercase mb-1">
                  Assigned Tournament *
                </label>
                <select
                  value={formTournamentId}
                  onChange={(e) => setFormTournamentId(e.target.value)}
                  disabled={!!editingTeam}
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] text-xs cursor-pointer disabled:opacity-60"
                  required
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.sport_type})
                    </option>
                  ))}
                </select>
              </div>

              {/* Team Name */}
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-muted)] uppercase mb-1">
                  Team / Competitor Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Barangay Central or Team Alpha"
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] text-xs"
                  required
                  autoFocus
                />
              </div>

              {/* Organization / Affiliation */}
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-muted)] uppercase mb-1">
                  Barangay / Organization
                </label>
                <input
                  type="text"
                  value={formOrganization}
                  onChange={(e) => setFormOrganization(e.target.value)}
                  placeholder="e.g., Barangay Poblacion Sports Club"
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] text-xs"
                />
              </div>

              {/* Form Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)] font-sans">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsFormModalOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? 'Saving...' : editingTeam ? 'Update Team' : 'Register Team'}</span>
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Duplicate Team Alert Modal */}
      {duplicateWarning && (
        <DuplicateTeamAlertModal
          isOpen={duplicateWarning.isOpen}
          proposedTeamName={duplicateWarning.proposedName}
          existingTeamName={duplicateWarning.existingName}
          onCancel={() => setDuplicateWarning(null)}
          onRename={() => setDuplicateWarning(null)}
          onProceedAnyway={() => {
            setDuplicateWarning(null);
            handleSaveTeam(true);
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {teamToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-sm bg-[var(--surface)] text-[var(--text-primary)] rounded-lg shadow-2xl border border-[var(--border)] p-4 space-y-3 font-sans">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-bold text-sm">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>Confirm Team Deletion</span>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Are you sure you want to remove team <strong>{teamToDelete.name}</strong> from the municipal directory?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTeamToDelete(null)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleDeleteTeam}
                disabled={isDeleting}
              >
                {isDeleting ? 'Deleting...' : 'Delete Team'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

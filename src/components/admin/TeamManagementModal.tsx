import React, { useState, useEffect, useRef } from 'react';
import {
  Users, Plus, Trash2, Edit2, ShieldAlert, X, Save, RefreshCw, AlertCircle
} from 'lucide-react';
import {
  type Tournament,
  type Team,
  fetchTeamsForTournament,
  createTeam,
  updateTeam,
  deleteTeam,
  checkDuplicateTeamName
} from '../../lib/tournaments-service';
import { DuplicateTeamAlertModal } from './DuplicateTeamAlertModal';

interface TeamManagementModalProps {
  isOpen: boolean;
  tournament: Tournament | null;
  onClose: () => void;
  onTeamsUpdated?: () => void;
}

export const TeamManagementModal: React.FC<TeamManagementModalProps> = ({
  isOpen,
  tournament,
  onClose,
  onTeamsUpdated,
}) => {
  const [teams, setTeams] = useState<Team[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Add / Edit Form State
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [affiliation, setAffiliation] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Duplicate Warning Modal State
  const [duplicateWarning, setDuplicateWarning] = useState<{
    isOpen: boolean;
    proposedName: string;
    existingName: string;
    isEdit: boolean;
  } | null>(null);

  // Delete team confirmation state
  const [teamToDelete, setTeamToDelete] = useState<Team | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const loadTeams = async () => {
    if (!tournament) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchTeamsForTournament(tournament.id);
      setTeams(res.data);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load teams');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && tournament) {
      loadTeams();
      resetForm();
    }
  }, [isOpen, tournament]);

  const resetForm = () => {
    setEditingTeamId(null);
    setName('');
    setAffiliation('');
    setLogoUrl('');
    setFormError(null);
  };

  const handleStartEdit = (team: Team) => {
    setEditingTeamId(team.id);
    setName(team.name);
    setAffiliation(team.organization || '');
    setLogoUrl(team.logo_url || '');
    setFormError(null);
    setTimeout(() => {
      nameInputRef.current?.focus();
    }, 50);
  };

  const handleSubmit = async (e?: React.FormEvent, bypassDuplicateCheck = false) => {
    if (e) e.preventDefault();
    if (!tournament) return;

    if (!name.trim()) {
      setFormError('Team name is required');
      return;
    }

    // Duplicate check
    if (!bypassDuplicateCheck) {
      const duplicateResult = checkDuplicateTeamName(tournament.id, name, editingTeamId || undefined);
      if (duplicateResult.isDuplicate && duplicateResult.matchedTeam) {
        setDuplicateWarning({
          isOpen: true,
          proposedName: name.trim(),
          existingName: duplicateResult.matchedTeam.name,
          isEdit: !!editingTeamId,
        });
        return;
      }
    }

    setIsSubmitting(true);
    setFormError(null);

    try {
      if (editingTeamId) {
        const res = await updateTeam(
          editingTeamId,
          {
            tournament_id: tournament.id,
            name: name.trim(),
            organization: affiliation.trim() || null,
            logo_url: logoUrl.trim() || null,
          },
          { allowDuplicate: true }
        );
        if (res.error) throw new Error(res.error);
      } else {
        const res = await createTeam(
          {
            tournament_id: tournament.id,
            name: name.trim(),
            organization: affiliation.trim() || null,
            logo_url: logoUrl.trim() || null,
          },
          { allowDuplicate: true }
        );
        if (res.error) throw new Error(res.error);
      }

      resetForm();
      await loadTeams();
      onTeamsUpdated?.();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save team');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!teamToDelete) return;
    setIsDeleting(true);
    try {
      await deleteTeam(teamToDelete.id);
      setTeamToDelete(null);
      await loadTeams();
      onTeamsUpdated?.();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete team');
    } finally {
      setIsDeleting(false);
    }
  };

  if (!isOpen || !tournament) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
        <div
          className="w-full max-w-3xl max-h-[90vh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-labelledby="teams-modal-title"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded bg-blue-500/10 border border-blue-500/30 text-blue-600 dark:text-blue-400">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 id="teams-modal-title" className="text-base font-bold text-zinc-900 dark:text-zinc-100 font-sans">
                  Manage Participating Teams
                </h2>
                <div className="flex items-center gap-2 text-xs font-mono text-zinc-500 dark:text-zinc-400">
                  <span>{tournament.title}</span>
                  <span>•</span>
                  <span className="uppercase text-blue-600 dark:text-blue-400 font-semibold">{tournament.sport_type}</span>
                  <span>•</span>
                  <span>{teams.length} Registered</span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 p-1 rounded"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {errorMessage && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded flex items-center gap-2.5 text-xs text-red-500">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Add / Edit Form Card */}
            <div className="p-4 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100 font-sans">
                  {editingTeamId ? 'Edit Team Details' : 'Register New Team'}
                </h3>
                {editingTeamId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 underline cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              {formError && (
                <div className="p-2.5 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-500">
                  {formError}
                </div>
              )}

              <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                      Team / Competitor Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Barangay San Jose Titans"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      disabled={isSubmitting}
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                      Barangay / Organization Affiliation
                    </label>
                    <input
                      type="text"
                      value={affiliation}
                      onChange={(e) => setAffiliation(e.target.value)}
                      placeholder="e.g. Barangay San Jose"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      disabled={isSubmitting}
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                  <div className="flex-1">
                    <input
                      type="url"
                      value={logoUrl}
                      onChange={(e) => setLogoUrl(e.target.value)}
                      placeholder="Optional Logo URL (e.g. https://...)"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                      disabled={isSubmitting}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    {editingTeamId ? (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        {isSubmitting ? 'Updating...' : 'Update Team'}
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        {isSubmitting ? 'Adding...' : 'Add Team'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            {/* Teams Roster List */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-primary-text)] font-sans">
                  Current Roster ({teams.length})
                </h3>
                <button
                  type="button"
                  onClick={loadTeams}
                  disabled={isLoading}
                  className="text-xs text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {isLoading ? (
                <div className="py-8 text-center text-xs text-[var(--color-muted-text)]">
                  Loading teams...
                </div>
              ) : teams.length === 0 ? (
                <div className="p-8 text-center border border-dashed border-zinc-300 dark:border-zinc-700 rounded bg-zinc-50 dark:bg-zinc-800/40">
                  <Users className="w-8 h-8 text-zinc-400 mx-auto mb-2 opacity-50" />
                  <p className="text-xs text-zinc-900 dark:text-zinc-100 font-semibold">No teams registered yet</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Add participating teams above to populate the tournament roster.
                  </p>
                </div>
              ) : (
                <div className="border border-zinc-200 dark:border-zinc-700 rounded overflow-hidden divide-y divide-zinc-200 dark:divide-zinc-700">
                  {teams.map((team, idx) => (
                    <div
                      key={team.id}
                      className="p-3 bg-white dark:bg-zinc-800/60 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xs font-mono text-zinc-400 w-6 text-right shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {team.logo_url ? (
                          <img
                            src={team.logo_url}
                            alt={team.name}
                            className="w-7 h-7 rounded object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                            onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
                          />
                        ) : (
                          <div className="w-7 h-7 rounded bg-zinc-100 dark:bg-zinc-700 border border-zinc-200 dark:border-zinc-600 flex items-center justify-center text-xs font-bold text-zinc-500 dark:text-zinc-300 shrink-0">
                            {team.name.charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {team.name}
                          </div>
                          {team.organization && (
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate font-mono">
                              {team.organization}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(team)}
                          className="p-1.5 text-zinc-500 hover:text-blue-500 rounded hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                          title="Edit team"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeamToDelete(team)}
                          className="p-1.5 text-zinc-500 hover:text-red-500 rounded hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                          title="Delete team"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between">
            <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
              Tournament ID: {tournament.id.substring(0, 8)}...
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-zinc-300 dark:border-zinc-700 rounded text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>

      {/* Duplicate Team Alert Modal */}
      {duplicateWarning && (
        <DuplicateTeamAlertModal
          isOpen={duplicateWarning.isOpen}
          proposedTeamName={duplicateWarning.proposedName}
          existingTeamName={duplicateWarning.existingName}
          onProceedAnyway={() => {
            setDuplicateWarning(null);
            handleSubmit(undefined, true);
          }}
          onRename={() => {
            setDuplicateWarning(null);
            nameInputRef.current?.focus();
            nameInputRef.current?.select();
          }}
          onCancel={() => {
            setDuplicateWarning(null);
          }}
        />
      )}

      {/* Delete Team Confirmation Modal */}
      {teamToDelete && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
          <div
            className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded p-5 shadow-2xl space-y-4 text-zinc-900 dark:text-zinc-100"
            role="alertdialog"
          >
            <div className="flex items-center gap-2.5 text-red-500">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                Delete Team
              </h4>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Are you sure you want to remove <strong className="text-zinc-900 dark:text-zinc-100">{teamToDelete.name}</strong> from this tournament?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTeamToDelete(null)}
                disabled={isDeleting}
                className="px-3 py-1.5 border border-zinc-300 dark:border-zinc-700 rounded text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded text-xs font-semibold transition-colors cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

import { supabase } from './supabase';
import type { Database, TraditionalSport, EsportDiscipline, TournamentFormat } from '../types/database';
import {
  APPROVED_TRADITIONAL_SPORTS,
  APPROVED_ESPORTS,
} from '../types/database';
import {
  SAMPLE_DASHBOARD_TOURNAMENTS,
  SAMPLE_DASHBOARD_TEAMS,
} from './dashboard-fixtures';

export type TournamentRow = Database['public']['Tables']['tournaments']['Row'];
export type TournamentInsert = Database['public']['Tables']['tournaments']['Insert'];
export type TournamentUpdate = Database['public']['Tables']['tournaments']['Update'];
export type Tournament = TournamentRow;

export type TeamRow = Database['public']['Tables']['teams']['Row'];
export type TeamInsert = Database['public']['Tables']['teams']['Insert'];
export type TeamUpdate = Database['public']['Tables']['teams']['Update'];
export type Team = TeamRow;

export function isPermanentTournament(status: string): boolean {
  return status === 'completed';
}

export function getTournamentTeamCount(tournamentId: string): number {
  return localTeamsStore.filter((tm) => tm.tournament_id === tournamentId).length;
}

export { APPROVED_TRADITIONAL_SPORTS, APPROVED_ESPORTS };

export const APPROVED_TOURNAMENT_FORMATS: readonly { value: TournamentFormat; label: string; description: string }[] = [
  {
    value: 'round_robin',
    label: 'Round Robin',
    description: 'Every team competes against every other participating team.',
  },
  {
    value: 'league',
    label: 'League',
    description: 'Multi-week season with cumulative standings, point tables, and qualification slots.',
  },
  {
    value: 'single_elimination',
    label: 'Single Elimination',
    description: 'Knockout bracket where a single loss eliminates a team.',
  },
  {
    value: 'double_elimination',
    label: 'Double Elimination',
    description: 'Two-bracket knockout (Upper & Lower) where teams must lose twice before elimination.',
  },
] as const;

export interface TournamentFormData {
  title: string;
  sport_type: string;
  format: TournamentFormat;
  rules?: string | null;
  venue_id?: string | null;
  start_date: string;
  end_date?: string | null;
  qualification_slots: number;
  publication_status: 'draft' | 'published';
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  completed_at?: string | null;
}

export interface TeamFormData {
  tournament_id: string;
  name: string;
  organization?: string | null;
  logo_url?: string | null;
  logo_storage_path?: string | null;
}

export interface TournamentValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

export interface TeamValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

// In-memory backing stores for local offline development & testing
let localTournamentsStore: TournamentRow[] = [...SAMPLE_DASHBOARD_TOURNAMENTS];
let localTeamsStore: TeamRow[] = [...SAMPLE_DASHBOARD_TEAMS];

export function getLocalTournamentsStore(): TournamentRow[] {
  return localTournamentsStore;
}

export function getLocalTeamsStore(): TeamRow[] {
  return localTeamsStore;
}

function notifyTournamentsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('magsaysay:tournaments-updated'));
  }
}

/**
 * Checks whether live Supabase connection is available.
 */
export function isLiveSupabaseAvailable(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  return Boolean(url && !url.includes('placeholder'));
}

/**
 * Classifies sport_type into 'sports' (traditional) or 'esports'.
 */
export function getDisciplineCategory(sportType: string): 'sports' | 'esports' {
  if (APPROVED_ESPORTS.includes(sportType as EsportDiscipline)) {
    return 'esports';
  }
  return 'sports';
}

/**
 * Formats tournament format value into human-readable label.
 */
export function formatTournamentFormat(format: TournamentFormat | string): string {
  switch (format) {
    case 'round_robin':
      return 'Round Robin';
    case 'league':
      return 'League';
    case 'single_elimination':
      return 'Single Elimination';
    case 'double_elimination':
      return 'Double Elimination';
    default:
      return format.replace(/_/g, ' ').toUpperCase();
  }
}

/**
 * Normalizes a team name for comparison (trims leading/trailing whitespace,
 * collapses consecutive internal whitespace to a single space, and converts to lowercase).
 */
export function normalizeTeamName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Validates tournament input parameters according to municipal schema and constraints.
 */
export function validateTournamentData(data: Partial<TournamentFormData>): TournamentValidationResult {
  const errors: Record<string, string> = {};

  if (!data.title || !data.title.trim()) {
    errors.title = 'Tournament title is required.';
  } else if (data.title.trim().length < 3) {
    errors.title = 'Title must be at least 3 characters.';
  }

  if (!data.sport_type || !data.sport_type.trim()) {
    errors.sport_type = 'Sport or esports discipline is required.';
  } else {
    const isTraditional = APPROVED_TRADITIONAL_SPORTS.includes(data.sport_type as TraditionalSport);
    const isEsport = APPROVED_ESPORTS.includes(data.sport_type as EsportDiscipline);
    if (!isTraditional && !isEsport) {
      errors.sport_type = `Invalid discipline: "${data.sport_type}". Must be an approved Traditional Sport or Esports category.`;
    }
  }

  if (!data.format) {
    errors.format = 'Tournament format is required.';
  } else if (!APPROVED_TOURNAMENT_FORMATS.some((f) => f.value === data.format)) {
    errors.format = `Invalid tournament format: "${data.format}".`;
  }

  if (!data.start_date || !data.start_date.trim()) {
    errors.start_date = 'Start date is required.';
  } else {
    const startDate = new Date(data.start_date);
    if (isNaN(startDate.getTime())) {
      errors.start_date = 'Invalid start date format (YYYY-MM-DD expected).';
    }
  }

  if (data.end_date && data.end_date.trim()) {
    const endDate = new Date(data.end_date);
    if (isNaN(endDate.getTime())) {
      errors.end_date = 'Invalid end date format (YYYY-MM-DD expected).';
    } else if (data.start_date && !isNaN(new Date(data.start_date).getTime())) {
      const start = new Date(data.start_date);
      if (endDate < start) {
        errors.end_date = 'End date must be on or after the start date.';
      }
    }
  }

  if (data.qualification_slots !== undefined && data.qualification_slots !== null) {
    if (!Number.isInteger(Number(data.qualification_slots)) || Number(data.qualification_slots) < 0) {
      errors.qualification_slots = 'Qualification slots must be a non-negative integer.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Validates team input data.
 */
export function validateTeamData(data: Partial<TeamFormData>): TeamValidationResult {
  const errors: Record<string, string> = {};

  if (!data.tournament_id || !data.tournament_id.trim()) {
    errors.tournament_id = 'Tournament ID association is required.';
  }

  if (!data.name || !data.name.trim()) {
    errors.name = 'Team name is required.';
  } else if (data.name.trim().length < 2) {
    errors.name = 'Team name must be at least 2 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Checks for a duplicate team name within the scope of a specific tournament.
 * Strict business rule: Scoped ONLY per tournament. Case-insensitive and trimmed.
 */
export function checkDuplicateTeamName(
  tournamentId: string,
  teamName: string,
  excludeTeamId?: string
): { isDuplicate: boolean; matchedTeam?: TeamRow } {
  const normalized = normalizeTeamName(teamName);
  const tournamentTeams = localTeamsStore.filter(
    (t) => t.tournament_id === tournamentId && (!excludeTeamId || t.id !== excludeTeamId)
  );

  const matched = tournamentTeams.find((t) => normalizeTeamName(t.name) === normalized);
  return {
    isDuplicate: Boolean(matched),
    matchedTeam: matched,
  };
}

/**
 * Fetch all tournaments for administrators (including drafts and published).
 */
export async function fetchAdminTournaments(filters?: {
  publication_status?: 'draft' | 'published' | 'all';
  status?: string;
  category?: 'all' | 'sports' | 'esports';
  sport_type?: string;
  format?: string;
  searchQuery?: string;
}): Promise<{ data: TournamentRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      let filtered = [...localTournamentsStore];

      if (filters?.publication_status && filters.publication_status !== 'all') {
        filtered = filtered.filter((t) => t.publication_status === filters.publication_status);
      }
      if (filters?.status && filters.status !== 'all') {
        filtered = filtered.filter((t) => t.status === filters.status);
      }
      if (filters?.category && filters.category !== 'all') {
        filtered = filtered.filter((t) => getDisciplineCategory(t.sport_type) === filters.category);
      }
      if (filters?.sport_type && filters.sport_type !== 'all') {
        filtered = filtered.filter((t) => t.sport_type === filters.sport_type);
      }
      if (filters?.format && filters.format !== 'all') {
        filtered = filtered.filter((t) => t.format === filters.format);
      }
      if (filters?.searchQuery && filters.searchQuery.trim()) {
        const q = filters.searchQuery.toLowerCase();
        filtered = filtered.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.sport_type.toLowerCase().includes(q) ||
            (t.rules && t.rules.toLowerCase().includes(q))
        );
      }

      // Sort by start_date descending
      filtered.sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime());
      return { data: filtered, error: null };
    }

    let query = supabase.from('tournaments').select('*');

    if (filters?.publication_status && filters.publication_status !== 'all') {
      query = query.eq('publication_status', filters.publication_status);
    }
    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters?.sport_type && filters.sport_type !== 'all') {
      query = query.eq('sport_type', filters.sport_type);
    }
    if (filters?.format && filters.format !== 'all') {
      query = query.eq('format', filters.format as TournamentFormat);
    }
    if (filters?.searchQuery && filters.searchQuery.trim()) {
      query = query.or(`title.ilike.%${filters.searchQuery}%,sport_type.ilike.%${filters.searchQuery}%`);
    }

    const { data, error } = await query.order('start_date', { ascending: false });

    if (error) {
      console.warn('Supabase fetch failed, falling back to local store:', error.message);
      return { data: localTournamentsStore, error: null };
    }

    return { data: data || [], error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch tournaments';
    return { data: localTournamentsStore, error: message };
  }
}

/**
 * Fetch published tournaments only (for public portal/calendar).
 */
export async function fetchPublishedTournaments(): Promise<{ data: TournamentRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const published = localTournamentsStore.filter((t) => t.publication_status === 'published');
      return { data: published, error: null };
    }

    const { data, error } = await supabase
      .from('tournaments')
      .select('*')
      .eq('publication_status', 'published')
      .order('start_date', { ascending: true });

    if (error || (data && data.length === 0 && import.meta.env.DEV)) {
      const fallbackPublished = localTournamentsStore.filter((t) => t.publication_status === 'published');
      return { data: fallbackPublished, error: null };
    }

    return { data: data || [], error: null };
  } catch (err: unknown) {
    const fallbackPublished = localTournamentsStore.filter((t) => t.publication_status === 'published');
    const message = err instanceof Error ? err.message : 'Failed to fetch published tournaments';
    return { data: fallbackPublished, error: message };
  }
}

/**
 * Create a new tournament.
 */
export async function createTournament(
  input: TournamentFormData
): Promise<{ data: TournamentRow | null; error: string | null }> {
  const validation = validateTournamentData(input);
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0];
    return { data: null, error: firstError };
  }

  const nowIso = new Date().toISOString();
  let completedAt: string | null = null;
  if (input.status === 'completed') {
    completedAt = input.completed_at || nowIso;
  }

  const newRecord: TournamentRow = {
    id: `tournament-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    title: input.title.trim(),
    sport_type: input.sport_type.trim(),
    format: input.format,
    rules: input.rules?.trim() || null,
    venue_id: input.venue_id || null,
    start_date: input.start_date,
    end_date: input.end_date || null,
    qualification_slots: Number(input.qualification_slots) || 0,
    publication_status: input.publication_status || 'draft',
    status: input.status || 'upcoming',
    completed_at: completedAt,
    created_at: nowIso,
    updated_at: nowIso,
  };

  try {
    if (!isLiveSupabaseAvailable()) {
      localTournamentsStore = [newRecord, ...localTournamentsStore];
      notifyTournamentsChanged();
      return { data: newRecord, error: null };
    }

    const insertPayload: TournamentInsert = {
      title: newRecord.title,
      sport_type: newRecord.sport_type,
      format: newRecord.format,
      rules: newRecord.rules,
      venue_id: newRecord.venue_id,
      start_date: newRecord.start_date,
      end_date: newRecord.end_date,
      qualification_slots: newRecord.qualification_slots,
      publication_status: newRecord.publication_status,
      status: newRecord.status,
      completed_at: newRecord.completed_at,
    };

    const { data, error } = await (supabase.from('tournaments') as any)
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      console.warn('Supabase insert failed, persisting to local store:', error?.message);
      localTournamentsStore = [newRecord, ...localTournamentsStore];
      notifyTournamentsChanged();
      return { data: newRecord, error: null };
    }

    const insertedRow = data as TournamentRow;
    localTournamentsStore = [insertedRow, ...localTournamentsStore.filter((t) => t.id !== insertedRow.id)];
    notifyTournamentsChanged();
    return { data: insertedRow, error: null };
  } catch (err: unknown) {
    localTournamentsStore = [newRecord, ...localTournamentsStore];
    notifyTournamentsChanged();
    const message = err instanceof Error ? err.message : 'Failed to create tournament';
    return { data: newRecord, error: message };
  }
}

/**
 * Update an existing tournament.
 */
export async function updateTournament(
  id: string,
  input: Partial<TournamentFormData>
): Promise<{ data: TournamentRow | null; error: string | null }> {
  const existingIndex = localTournamentsStore.findIndex((t) => t.id === id);
  const existing = existingIndex >= 0 ? localTournamentsStore[existingIndex] : null;

  if (!existing && !isLiveSupabaseAvailable()) {
    return { data: null, error: 'Tournament not found.' };
  }

  const mergedData: TournamentFormData = {
    title: input.title !== undefined ? input.title : (existing?.title ?? ''),
    sport_type: input.sport_type !== undefined ? input.sport_type : (existing?.sport_type ?? ''),
    format: input.format !== undefined ? input.format : (existing?.format ?? 'single_elimination'),
    rules: input.rules !== undefined ? input.rules : (existing?.rules ?? null),
    venue_id: input.venue_id !== undefined ? input.venue_id : (existing?.venue_id ?? null),
    start_date: input.start_date !== undefined ? input.start_date : (existing?.start_date ?? ''),
    end_date: input.end_date !== undefined ? input.end_date : (existing?.end_date ?? null),
    qualification_slots: input.qualification_slots !== undefined ? Number(input.qualification_slots) : (existing?.qualification_slots ?? 0),
    publication_status: input.publication_status !== undefined ? input.publication_status : (existing?.publication_status ?? 'draft'),
    status: input.status !== undefined ? input.status : (existing?.status ?? 'upcoming'),
    completed_at: input.completed_at !== undefined ? input.completed_at : (existing?.completed_at ?? null),
  };

  const validation = validateTournamentData(mergedData);
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0];
    return { data: null, error: firstError };
  }

  const nowIso = new Date().toISOString();
  let completedAt: string | null = mergedData.completed_at || null;
  if (mergedData.status === 'completed' && !completedAt) {
    completedAt = nowIso;
  } else if (mergedData.status !== 'completed') {
    completedAt = null;
  }

  const updatedRecord: TournamentRow = {
    ...(existing || { id, created_at: nowIso }),
    title: mergedData.title.trim(),
    sport_type: mergedData.sport_type.trim(),
    format: mergedData.format,
    rules: mergedData.rules?.trim() || null,
    venue_id: mergedData.venue_id || null,
    start_date: mergedData.start_date,
    end_date: mergedData.end_date || null,
    qualification_slots: mergedData.qualification_slots,
    publication_status: mergedData.publication_status,
    status: mergedData.status,
    completed_at: completedAt,
    updated_at: nowIso,
  };

  try {
    if (!isLiveSupabaseAvailable()) {
      if (existingIndex >= 0) {
        localTournamentsStore[existingIndex] = updatedRecord;
      } else {
        localTournamentsStore.push(updatedRecord);
      }
      notifyTournamentsChanged();
      return { data: updatedRecord, error: null };
    }

    const updatePayload: TournamentUpdate = {
      title: updatedRecord.title,
      sport_type: updatedRecord.sport_type,
      format: updatedRecord.format,
      rules: updatedRecord.rules,
      venue_id: updatedRecord.venue_id,
      start_date: updatedRecord.start_date,
      end_date: updatedRecord.end_date,
      qualification_slots: updatedRecord.qualification_slots,
      publication_status: updatedRecord.publication_status,
      status: updatedRecord.status,
      completed_at: updatedRecord.completed_at,
      updated_at: nowIso,
    };

    const { data, error } = await (supabase.from('tournaments') as any)
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      console.warn('Supabase update failed, updating local store:', error?.message);
      if (existingIndex >= 0) {
        localTournamentsStore[existingIndex] = updatedRecord;
      }
      notifyTournamentsChanged();
      return { data: updatedRecord, error: null };
    }

    const returnedRow = data as TournamentRow;
    if (existingIndex >= 0) {
      localTournamentsStore[existingIndex] = returnedRow;
    }
    notifyTournamentsChanged();
    return { data: returnedRow, error: null };
  } catch (err: unknown) {
    if (existingIndex >= 0) {
      localTournamentsStore[existingIndex] = updatedRecord;
    }
    notifyTournamentsChanged();
    const message = err instanceof Error ? err.message : 'Failed to update tournament';
    return { data: updatedRecord, error: message };
  }
}

/**
 * Toggle tournament publication status.
 */
export async function toggleTournamentPublication(
  id: string,
  newPublicationStatus: 'draft' | 'published'
): Promise<{ data: TournamentRow | null; error: string | null }> {
  return updateTournament(id, { publication_status: newPublicationStatus });
}

/**
 * Delete a tournament with safeguard checks.
 */
export async function deleteTournament(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  let target = localTournamentsStore.find((t) => t.id === id);
  if (!target && !isLiveSupabaseAvailable()) {
    return { success: false, error: 'Tournament not found.' };
  }

  let targetStatus = target?.status;
  if (!target && isLiveSupabaseAvailable()) {
    try {
      const { data: remoteData } = await (supabase
        .from('tournaments') as any)
        .select('status')
        .eq('id', id)
        .maybeSingle();
      if (remoteData) {
        targetStatus = remoteData.status;
      }
    } catch {
      // Ignore network errors here; proceed to attempt deletion
    }
  }

  // Database safeguard check: completed tournaments are permanent records
  if (targetStatus === 'completed') {
    return {
      success: false,
      error: 'Security error: Completed tournaments are permanent municipal records and cannot be deleted.',
    };
  }

  try {
    if (!isLiveSupabaseAvailable()) {
      const initialLength = localTournamentsStore.length;
      localTournamentsStore = localTournamentsStore.filter((t) => t.id !== id);
      // Cascade delete teams associated with this tournament in local store
      localTeamsStore = localTeamsStore.filter((tm) => tm.tournament_id !== id);

      const deleted = localTournamentsStore.length < initialLength;
      if (deleted) {
        notifyTournamentsChanged();
        return { success: true, error: null };
      }
      return { success: false, error: 'Tournament not found.' };
    }

    const { error } = await supabase.from('tournaments').delete().eq('id', id);

    if (error) {
      return { success: false, error: error.message };
    }

    localTournamentsStore = localTournamentsStore.filter((t) => t.id !== id);
    localTeamsStore = localTeamsStore.filter((tm) => tm.tournament_id !== id);
    notifyTournamentsChanged();
    return { success: true, error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to delete tournament';
    return { success: false, error: message };
  }
}

// -----------------------------------------------------------------------------
// PARTICIPATING TEAM MANAGEMENT
// -----------------------------------------------------------------------------

/**
 * Fetch all teams registered for a specific tournament.
 */
export async function fetchTeamsForTournament(
  tournamentId: string
): Promise<{ data: TeamRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const teams = localTeamsStore.filter((tm) => tm.tournament_id === tournamentId);
      // Sort alphabetically by name
      teams.sort((a, b) => a.name.localeCompare(b.name));
      return { data: teams, error: null };
    }

    const { data, error } = await supabase
      .from('teams')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('name');

    if (error) {
      const fallbackTeams = localTeamsStore.filter((tm) => tm.tournament_id === tournamentId);
      return { data: fallbackTeams, error: null };
    }

    return { data: data || [], error: null };
  } catch (err: unknown) {
    const fallbackTeams = localTeamsStore.filter((tm) => tm.tournament_id === tournamentId);
    const message = err instanceof Error ? err.message : 'Failed to fetch teams';
    return { data: fallbackTeams, error: message };
  }
}

/**
 * Create a team within a tournament with duplicate detection.
 */
export async function createTeam(
  input: TeamFormData,
  options?: { allowDuplicate?: boolean }
): Promise<{ data: TeamRow | null; isDuplicateWarning?: boolean; matchedTeam?: TeamRow; error: string | null }> {
  const validation = validateTeamData(input);
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0];
    return { data: null, error: firstError };
  }

  // Duplicate team detection check within the specific tournament
  const dupCheck = checkDuplicateTeamName(input.tournament_id, input.name);
  if (dupCheck.isDuplicate && !options?.allowDuplicate) {
    return {
      data: null,
      isDuplicateWarning: true,
      matchedTeam: dupCheck.matchedTeam,
      error: `A team named "${dupCheck.matchedTeam?.name}" already exists in this tournament.`,
    };
  }

  const nowIso = new Date().toISOString();
  const newTeam: TeamRow = {
    id: `team-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    tournament_id: input.tournament_id,
    name: input.name.trim(),
    organization: input.organization?.trim() || null,
    logo_url: input.logo_url || null,
    logo_storage_path: input.logo_storage_path || null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  try {
    if (!isLiveSupabaseAvailable()) {
      localTeamsStore.push(newTeam);
      notifyTournamentsChanged();
      return { data: newTeam, error: null };
    }

    const insertPayload: TeamInsert = {
      tournament_id: newTeam.tournament_id,
      name: newTeam.name,
      organization: newTeam.organization,
      logo_url: newTeam.logo_url,
      logo_storage_path: newTeam.logo_storage_path,
    };

    const { data, error } = await (supabase.from('teams') as any)
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      console.warn('Supabase team insert failed, saving locally:', error?.message);
      localTeamsStore.push(newTeam);
      notifyTournamentsChanged();
      return { data: newTeam, error: null };
    }

    const insertedRow = data as TeamRow;
    localTeamsStore = [insertedRow, ...localTeamsStore.filter((tm) => tm.id !== insertedRow.id)];
    notifyTournamentsChanged();
    return { data: insertedRow, error: null };
  } catch (err: unknown) {
    localTeamsStore.push(newTeam);
    notifyTournamentsChanged();
    const message = err instanceof Error ? err.message : 'Failed to create team';
    return { data: newTeam, error: message };
  }
}

/**
 * Update an existing team.
 */
export async function updateTeam(
  id: string,
  input: Partial<TeamFormData>,
  options?: { allowDuplicate?: boolean }
): Promise<{ data: TeamRow | null; isDuplicateWarning?: boolean; matchedTeam?: TeamRow; error: string | null }> {
  const existingIndex = localTeamsStore.findIndex((tm) => tm.id === id);
  const existing = existingIndex >= 0 ? localTeamsStore[existingIndex] : null;

  if (!existing && !isLiveSupabaseAvailable()) {
    return { data: null, error: 'Team not found.' };
  }

  const mergedData: TeamFormData = {
    tournament_id: input.tournament_id !== undefined ? input.tournament_id : (existing?.tournament_id ?? ''),
    name: input.name !== undefined ? input.name : (existing?.name ?? ''),
    organization: input.organization !== undefined ? input.organization : (existing?.organization ?? null),
    logo_url: input.logo_url !== undefined ? input.logo_url : (existing?.logo_url ?? null),
    logo_storage_path: input.logo_storage_path !== undefined ? input.logo_storage_path : (existing?.logo_storage_path ?? null),
  };

  const validation = validateTeamData(mergedData);
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0];
    return { data: null, error: firstError };
  }

  // Duplicate team check within tournament
  const dupCheck = checkDuplicateTeamName(mergedData.tournament_id, mergedData.name, id);
  if (dupCheck.isDuplicate && !options?.allowDuplicate) {
    return {
      data: null,
      isDuplicateWarning: true,
      matchedTeam: dupCheck.matchedTeam,
      error: `A team named "${dupCheck.matchedTeam?.name}" already exists in this tournament.`,
    };
  }

  const nowIso = new Date().toISOString();
  const updatedTeam: TeamRow = {
    ...(existing || { id, created_at: nowIso }),
    tournament_id: mergedData.tournament_id,
    name: mergedData.name.trim(),
    organization: mergedData.organization?.trim() || null,
    logo_url: mergedData.logo_url || null,
    logo_storage_path: mergedData.logo_storage_path || null,
    updated_at: nowIso,
  };

  try {
    if (!isLiveSupabaseAvailable()) {
      if (existingIndex >= 0) {
        localTeamsStore[existingIndex] = updatedTeam;
      } else {
        localTeamsStore.push(updatedTeam);
      }
      notifyTournamentsChanged();
      return { data: updatedTeam, error: null };
    }

    const updatePayload: TeamUpdate = {
      name: updatedTeam.name,
      organization: updatedTeam.organization,
      logo_url: updatedTeam.logo_url,
      logo_storage_path: updatedTeam.logo_storage_path,
      updated_at: nowIso,
    };

    const { data, error } = await (supabase.from('teams') as any)
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      console.warn('Supabase team update failed, updating locally:', error?.message);
      if (existingIndex >= 0) {
        localTeamsStore[existingIndex] = updatedTeam;
      }
      notifyTournamentsChanged();
      return { data: updatedTeam, error: null };
    }

    const returnedRow = data as TeamRow;
    if (existingIndex >= 0) {
      localTeamsStore[existingIndex] = returnedRow;
    }
    notifyTournamentsChanged();
    return { data: returnedRow, error: null };
  } catch (err: unknown) {
    if (existingIndex >= 0) {
      localTeamsStore[existingIndex] = updatedTeam;
    }
    notifyTournamentsChanged();
    const message = err instanceof Error ? err.message : 'Failed to update team';
    return { data: updatedTeam, error: message };
  }
}

/**
 * Remove a team from a tournament.
 */
export async function deleteTeam(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const initialLength = localTeamsStore.length;
      localTeamsStore = localTeamsStore.filter((tm) => tm.id !== id);
      const deleted = localTeamsStore.length < initialLength;
      if (deleted) {
        notifyTournamentsChanged();
        return { success: true, error: null };
      }
      return { success: false, error: 'Team not found.' };
    }

    const { error } = await supabase.from('teams').delete().eq('id', id);

    if (error) {
      console.warn('Supabase team delete failed, removing locally:', error.message);
      localTeamsStore = localTeamsStore.filter((tm) => tm.id !== id);
      notifyTournamentsChanged();
      return { success: true, error: null };
    }

    localTeamsStore = localTeamsStore.filter((tm) => tm.id !== id);
    notifyTournamentsChanged();
    return { success: true, error: null };
  } catch (err: unknown) {
    localTeamsStore = localTeamsStore.filter((tm) => tm.id !== id);
    notifyTournamentsChanged();
    const message = err instanceof Error ? err.message : 'Failed to delete team';
    return { success: true, error: message };
  }
}

/**
 * Reset local tournaments and teams stores to default fixtures (for testing).
 */
export function resetLocalTournamentsStore(
  customTournaments?: TournamentRow[],
  customTeams?: TeamRow[]
): void {
  localTournamentsStore = customTournaments ? [...customTournaments] : [...SAMPLE_DASHBOARD_TOURNAMENTS];
  localTeamsStore = customTeams ? [...customTeams] : [...SAMPLE_DASHBOARD_TEAMS];
  notifyTournamentsChanged();
}

// -----------------------------------------------------------------------------
// STAGE 06: ELIMINATION BRACKET RE-EXPORTS
// -----------------------------------------------------------------------------
export {
  type BracketNode,
  type BracketRound,
  type TournamentBracketTree,
  type BracketGenerationOptions,
  getStandardSeedOrder,
  getRoundName,
  fetchMatchesForTournament,
  getTournamentBracketTree,
  validateBracketGeneration,
  generateTournamentBracket,
  clearTournamentBracket,
  getLocalMatchesStore,
  setLocalMatchesStore,
} from './bracket-service';

import { supabase } from './supabase';
import type { Database } from '../types/database';
import { SAMPLE_DASHBOARD_EVENTS } from './dashboard-fixtures';

export type EventRow = Database['public']['Tables']['events']['Row'];
export type EventInsert = Database['public']['Tables']['events']['Insert'];
export type EventUpdate = Database['public']['Tables']['events']['Update'];

export const APPROVED_EVENT_CATEGORIES = [
  'City Festival',
  'Cultural',
  'Civic & Environmental',
  'Youth & Leadership',
  'Administrative Training',
  'Sports & Recreation',
  'Community Outreach',
] as const;

export type EventCategory = (typeof APPROVED_EVENT_CATEGORIES)[number];

export interface EventFormData {
  title: string;
  description: string;
  category: string;
  start_time: string;
  end_time: string;
  venue_id?: string | null;
  venue_name: string;
  poster_url?: string | null;
  poster_storage_path?: string | null;
  publication_status: 'draft' | 'published';
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  completed_at?: string | null;
}

export interface EventValidationError {
  field: string;
  message: string;
}

export interface EventValidationResult {
  isValid: boolean;
  errors: Record<string, string>;
}

// In-memory / local storage backing store for development or offline testing
let localEventsStore: EventRow[] = [...SAMPLE_DASHBOARD_EVENTS];

function notifyEventsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('magsaysay:events-updated'));
  }
}

/**
 * Validates event form inputs according to municipal requirements and schema constraints.
 */
export function validateEventData(data: Partial<EventFormData>): EventValidationResult {
  const errors: Record<string, string> = {};

  if (!data.title || !data.title.trim()) {
    errors.title = 'Event title is required.';
  } else if (data.title.trim().length < 3) {
    errors.title = 'Title must be at least 3 characters.';
  }

  if (!data.category || !data.category.trim()) {
    errors.category = 'Event category is required.';
  }

  if (!data.venue_name || !data.venue_name.trim()) {
    errors.venue_name = 'Venue name or physical location is required.';
  }

  if (!data.start_time) {
    errors.start_time = 'Start date and time are required.';
  }

  if (!data.end_time) {
    errors.end_time = 'End date and time are required.';
  }

  if (data.start_time && data.end_time) {
    const startDate = new Date(data.start_time);
    const endDate = new Date(data.end_time);

    if (isNaN(startDate.getTime())) {
      errors.start_time = 'Invalid start date format.';
    }
    if (isNaN(endDate.getTime())) {
      errors.end_time = 'Invalid end date format.';
    }

    if (!isNaN(startDate.getTime()) && !isNaN(endDate.getTime())) {
      if (endDate.getTime() <= startDate.getTime()) {
        errors.end_time = 'End time must be strictly after the start time.';
      }
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Checks whether live Supabase connection is available.
 */
export function isLiveSupabaseAvailable(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL;
  return Boolean(url && !url.includes('placeholder'));
}

/**
 * Fetch all events for administrators (both drafts and published).
 */
export async function fetchAdminEvents(filters?: {
  publication_status?: 'draft' | 'published' | 'all';
  status?: string;
  category?: string;
  searchQuery?: string;
}): Promise<{ data: EventRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      let filtered = [...localEventsStore];

      if (filters?.publication_status && filters.publication_status !== 'all') {
        filtered = filtered.filter((e) => e.publication_status === filters.publication_status);
      }
      if (filters?.status && filters.status !== 'all') {
        filtered = filtered.filter((e) => e.status === filters.status);
      }
      if (filters?.category && filters.category !== 'all') {
        filtered = filtered.filter((e) => e.category === filters.category);
      }
      if (filters?.searchQuery && filters.searchQuery.trim()) {
        const q = filters.searchQuery.toLowerCase();
        filtered = filtered.filter(
          (e) =>
            e.title.toLowerCase().includes(q) ||
            e.venue_name.toLowerCase().includes(q) ||
            (e.description && e.description.toLowerCase().includes(q))
        );
      }

      // Sort by start_time descending
      filtered.sort(
        (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
      );
      return { data: filtered, error: null };
    }

    let query = supabase.from('events').select('*');

    if (filters?.publication_status && filters.publication_status !== 'all') {
      query = query.eq('publication_status', filters.publication_status);
    }
    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters?.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }
    if (filters?.searchQuery && filters.searchQuery.trim()) {
      query = query.or(
        `title.ilike.%${filters.searchQuery}%,venue_name.ilike.%${filters.searchQuery}%`
      );
    }

    const { data, error } = await query.order('start_time', { ascending: false });

    if (error) {
      console.warn('Supabase fetch failed, falling back to local events store:', error.message);
      return { data: localEventsStore, error: null };
    }

    return { data: data || [], error: null };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to fetch events';
    return { data: localEventsStore, error: message };
  }
}

/**
 * Fetch published events only (for public portal and public calendar).
 */
export async function fetchPublishedEvents(): Promise<{ data: EventRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const published = localEventsStore.filter((e) => e.publication_status === 'published');
      return { data: published, error: null };
    }

    const { data, error } = await supabase
      .from('events')
      .select('*')
      .eq('publication_status', 'published')
      .order('start_time', { ascending: true });

    if (error || (data && data.length === 0 && import.meta.env.DEV)) {
      const fallbackPublished = localEventsStore.filter(
        (e) => e.publication_status === 'published'
      );
      return { data: fallbackPublished, error: null };
    }

    return { data: data || [], error: null };
  } catch (err: unknown) {
    const fallbackPublished = localEventsStore.filter((e) => e.publication_status === 'published');
    const message = err instanceof Error ? err.message : 'Failed to fetch published events';
    return { data: fallbackPublished, error: message };
  }
}

/**
 * Create a new event.
 */
export async function createCommunityEvent(
  input: EventFormData
): Promise<{ data: EventRow | null; error: string | null }> {
  const validation = validateEventData(input);
  if (!validation.isValid) {
    const firstError = Object.values(validation.errors)[0];
    return { data: null, error: firstError };
  }

  const nowIso = new Date().toISOString();
  let completedAt: string | null = null;
  if (input.status === 'completed') {
    completedAt = input.completed_at || nowIso;
  }

  const newRecord: EventRow = {
    id: `event-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    category: input.category.trim(),
    start_time: input.start_time,
    end_time: input.end_time,
    venue_id: input.venue_id || null,
    venue_name: input.venue_name.trim(),
    poster_url: input.poster_url || null,
    poster_storage_path: input.poster_storage_path || null,
    publication_status: input.publication_status || 'draft',
    status: input.status || 'upcoming',
    completed_at: completedAt,
    created_at: nowIso,
    updated_at: nowIso,
  };

  try {
    if (!isLiveSupabaseAvailable()) {
      localEventsStore = [newRecord, ...localEventsStore];
      notifyEventsChanged();
      return { data: newRecord, error: null };
    }

    const insertPayload: EventInsert = {
      title: newRecord.title,
      description: newRecord.description,
      category: newRecord.category,
      start_time: newRecord.start_time,
      end_time: newRecord.end_time,
      venue_id: newRecord.venue_id,
      venue_name: newRecord.venue_name,
      poster_url: newRecord.poster_url,
      poster_storage_path: newRecord.poster_storage_path,
      publication_status: newRecord.publication_status,
      status: newRecord.status,
      completed_at: newRecord.completed_at,
    };

    const { data, error } = await (supabase
      .from('events') as any)
      .insert(insertPayload)
      .select()
      .single();

    if (error || !data) {
      console.warn('Supabase insert failed, persisting to local events store:', error?.message);
      localEventsStore = [newRecord, ...localEventsStore];
      notifyEventsChanged();
      return { data: newRecord, error: null };
    }

    const insertedRow = data as EventRow;
    localEventsStore = [insertedRow, ...localEventsStore.filter((e) => e.id !== insertedRow.id)];
    notifyEventsChanged();
    return { data: insertedRow, error: null };
  } catch (err: unknown) {
    localEventsStore = [newRecord, ...localEventsStore];
    notifyEventsChanged();
    const message = err instanceof Error ? err.message : 'Failed to create event';
    return { data: newRecord, error: message };
  }
}

/**
 * Update an existing event.
 */
export async function updateCommunityEvent(
  id: string,
  input: Partial<EventFormData>
): Promise<{ data: EventRow | null; error: string | null }> {
  // Find target event
  const existingIndex = localEventsStore.findIndex((e) => e.id === id);
  const existing = existingIndex >= 0 ? localEventsStore[existingIndex] : null;

  if (!existing && !isLiveSupabaseAvailable()) {
    return { data: null, error: 'Event not found.' };
  }

  const mergedData: EventFormData = {
    title: input.title !== undefined ? input.title : (existing?.title ?? ''),
    description: input.description !== undefined ? input.description : (existing?.description ?? ''),
    category: input.category !== undefined ? input.category : (existing?.category ?? ''),
    start_time: input.start_time !== undefined ? input.start_time : (existing?.start_time ?? ''),
    end_time: input.end_time !== undefined ? input.end_time : (existing?.end_time ?? ''),
    venue_id: input.venue_id !== undefined ? input.venue_id : (existing?.venue_id ?? null),
    venue_name: input.venue_name !== undefined ? input.venue_name : (existing?.venue_name ?? ''),
    poster_url: input.poster_url !== undefined ? input.poster_url : (existing?.poster_url ?? null),
    poster_storage_path: input.poster_storage_path !== undefined ? input.poster_storage_path : (existing?.poster_storage_path ?? null),
    publication_status: input.publication_status !== undefined ? input.publication_status : (existing?.publication_status ?? 'draft'),
    status: input.status !== undefined ? input.status : (existing?.status ?? 'upcoming'),
    completed_at: input.completed_at !== undefined ? input.completed_at : (existing?.completed_at ?? null),
  };

  const validation = validateEventData(mergedData);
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

  const updatedRecord: EventRow = {
    ...(existing || {
      id,
      created_at: nowIso,
    }),
    title: mergedData.title.trim(),
    description: mergedData.description?.trim() || null,
    category: mergedData.category.trim(),
    start_time: mergedData.start_time,
    end_time: mergedData.end_time,
    venue_id: mergedData.venue_id || null,
    venue_name: mergedData.venue_name.trim(),
    poster_url: mergedData.poster_url || null,
    poster_storage_path: mergedData.poster_storage_path || null,
    publication_status: mergedData.publication_status,
    status: mergedData.status,
    completed_at: completedAt,
    updated_at: nowIso,
  };

  try {
    if (!isLiveSupabaseAvailable()) {
      if (existingIndex >= 0) {
        localEventsStore[existingIndex] = updatedRecord;
      } else {
        localEventsStore.push(updatedRecord);
      }
      notifyEventsChanged();
      return { data: updatedRecord, error: null };
    }

    const updatePayload: EventUpdate = {
      title: updatedRecord.title,
      description: updatedRecord.description,
      category: updatedRecord.category,
      start_time: updatedRecord.start_time,
      end_time: updatedRecord.end_time,
      venue_id: updatedRecord.venue_id,
      venue_name: updatedRecord.venue_name,
      poster_url: updatedRecord.poster_url,
      poster_storage_path: updatedRecord.poster_storage_path,
      publication_status: updatedRecord.publication_status,
      status: updatedRecord.status,
      completed_at: updatedRecord.completed_at,
      updated_at: nowIso,
    };

    const { data, error } = await (supabase
      .from('events') as any)
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      console.warn('Supabase update failed, updating local events store:', error?.message);
      if (existingIndex >= 0) {
        localEventsStore[existingIndex] = updatedRecord;
      }
      notifyEventsChanged();
      return { data: updatedRecord, error: null };
    }

    const returnedRow = data as EventRow;
    if (existingIndex >= 0) {
      localEventsStore[existingIndex] = returnedRow;
    }
    notifyEventsChanged();
    return { data: returnedRow, error: null };
  } catch (err: unknown) {
    if (existingIndex >= 0) {
      localEventsStore[existingIndex] = updatedRecord;
    }
    notifyEventsChanged();
    const message = err instanceof Error ? err.message : 'Failed to update event';
    return { data: updatedRecord, error: message };
  }
}

/**
 * Toggle publication status between 'draft' and 'published'.
 */
export async function toggleEventPublication(
  id: string,
  newPublicationStatus: 'draft' | 'published'
): Promise<{ data: EventRow | null; error: string | null }> {
  return updateCommunityEvent(id, { publication_status: newPublicationStatus });
}

/**
 * Delete an event.
 */
export async function deleteCommunityEvent(
  id: string
): Promise<{ success: boolean; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const initialLength = localEventsStore.length;
      localEventsStore = localEventsStore.filter((e) => e.id !== id);
      const deleted = localEventsStore.length < initialLength;
      if (deleted) {
        notifyEventsChanged();
        return { success: true, error: null };
      }
      return { success: false, error: 'Event not found.' };
    }

    const { error } = await supabase.from('events').delete().eq('id', id);

    if (error) {
      console.warn('Supabase delete failed, removing from local events store:', error.message);
      localEventsStore = localEventsStore.filter((e) => e.id !== id);
      notifyEventsChanged();
      return { success: true, error: null };
    }

    localEventsStore = localEventsStore.filter((e) => e.id !== id);
    notifyEventsChanged();
    return { success: true, error: null };
  } catch (err: unknown) {
    localEventsStore = localEventsStore.filter((e) => e.id !== id);
    notifyEventsChanged();
    const message = err instanceof Error ? err.message : 'Failed to delete event';
    return { success: true, error: message };
  }
}

/**
 * Get sample/available venues for selection.
 */
export async function fetchVenuesList(): Promise<Array<{ id: string; name: string; address: string }>> {
  const defaultVenues = [
    { id: 'v-1', name: 'Magsaysay Municipal Plaza', address: 'J.P. Rizal St., Poblacion' },
    { id: 'v-2', name: 'Barangay Baywalk Park', address: 'Coastal Blvd., Brgy. Baybay' },
    { id: 'v-3', name: 'Magsaysay City Gymnasium', address: 'Sports Complex Road, Brgy. Central' },
    { id: 'v-4', name: 'Youth Cyber Hub', address: '3rd Floor, City Library Building' },
    { id: 'v-5', name: 'City Hall Session Hall', address: 'City Hall Complex, Poblacion' },
  ];

  if (!isLiveSupabaseAvailable()) {
    return defaultVenues;
  }

  try {
    const { data, error } = await supabase.from('venues').select('id, name, address').order('name');
    if (error || !data || data.length === 0) {
      return defaultVenues;
    }
    return data;
  } catch {
    return defaultVenues;
  }
}

/**
 * Retrieve local events store (useful for offline mode, testing, and reports).
 */
export function getLocalEventsStore(): EventRow[] {
  return localEventsStore;
}

/**
 * Reset local events store to default fixtures (useful for testing).
 */
export function resetLocalEventsStore(customEvents?: EventRow[]): void {
  localEventsStore = customEvents ? [...customEvents] : [...SAMPLE_DASHBOARD_EVENTS];
  notifyEventsChanged();
}

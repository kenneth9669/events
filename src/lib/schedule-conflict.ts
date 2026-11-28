/**
 * Schedule Conflict Detection Helper
 * Provides client-side preview and validates time ranges before triggering
 * the transactional server-side advisory-locked scheduling function.
 */

export interface ScheduleInterval {
  start: Date;
  end: Date;
}

/**
 * Validates half-open time interval overlap [start, end)
 * Activities can start at the exact moment another ends without conflict.
 */
export function intervalsOverlap(a: ScheduleInterval, b: ScheduleInterval): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

/**
 * Calculates end time based on start time and duration in minutes.
 */
export function calculateEndTime(startTime: Date | string, durationMinutes: number = 120): Date {
  const start = new Date(startTime);
  return new Date(start.getTime() + durationMinutes * 60 * 1000);
}

/**
 * Formats time conflict error message with entity details.
 */
export function formatConflictErrorMessage(conflict: {
  conflict_type: string;
  conflicting_title: string;
  conflicting_start: string;
  conflicting_end: string;
}): string {
  const startStr = new Date(conflict.conflicting_start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const endStr = new Date(conflict.conflicting_end).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  switch (conflict.conflict_type) {
    case 'VENUE_MATCH':
    case 'VENUE_EVENT':
      return `Venue conflict: "${conflict.conflicting_title}" is scheduled from ${startStr} to ${endStr}.`;
    case 'TEAM_A_BUSY':
      return `Team A conflict: Team A is playing in "${conflict.conflicting_title}" from ${startStr} to ${endStr}.`;
    case 'TEAM_B_BUSY':
      return `Team B conflict: Team B is playing in "${conflict.conflicting_title}" from ${startStr} to ${endStr}.`;
    default:
      return `Schedule conflict detected with "${conflict.conflicting_title}".`;
  }
}

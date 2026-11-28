export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type PublicationStatus = 'draft' | 'published';
export type ActivityStatus = 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
export type MatchStatus = 'scheduled' | 'ongoing' | 'completed' | 'postponed' | 'cancelled';
export type TournamentFormat = 'round_robin' | 'league' | 'single_elimination' | 'double_elimination';
export type BracketType = 'upper' | 'lower' | 'final' | 'round_robin';
export type SeriesFormat = 'best_of_1' | 'best_of_3' | 'best_of_5' | 'best_of_7' | 'best_of_custom';
export type StorageQueueStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type TraditionalSport =
  | 'Basketball'
  | 'Volleyball'
  | 'Badminton'
  | 'Football'
  | 'Pickleball';

export type EsportDiscipline =
  | 'Mobile Legends: Bang Bang'
  | 'Call of Duty: Mobile'
  | 'PUBG'
  | 'Blood Strike';

export type ApprovedSportType = TraditionalSport | EsportDiscipline;

export const APPROVED_TRADITIONAL_SPORTS: readonly TraditionalSport[] = [
  'Basketball',
  'Volleyball',
  'Badminton',
  'Football',
  'Pickleball',
] as const;

export const APPROVED_ESPORTS: readonly EsportDiscipline[] = [
  'Mobile Legends: Bang Bang',
  'Call of Duty: Mobile',
  'PUBG',
  'Blood Strike',
] as const;

export interface Database {
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          role: 'admin';
          is_active: boolean;
          is_locked: boolean;
          locked_until: string | null;
          failed_login_attempts: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          email: string;
          role?: 'admin';
          is_active?: boolean;
          is_locked?: boolean;
          locked_until?: string | null;
          failed_login_attempts?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          role?: 'admin';
          is_active?: boolean;
          is_locked?: boolean;
          locked_until?: string | null;
          failed_login_attempts?: number;
          created_at?: string;
          updated_at?: string;
        };
      };
      venues: {
        Row: {
          id: string;
          name: string;
          address: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          address: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          address?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      events: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          category: string;
          start_time: string;
          end_time: string;
          venue_id: string | null;
          venue_name: string;
          poster_url: string | null;
          poster_storage_path: string | null;
          publication_status: PublicationStatus;
          status: ActivityStatus;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          category?: string;
          start_time: string;
          end_time: string;
          venue_id?: string | null;
          venue_name: string;
          poster_url?: string | null;
          poster_storage_path?: string | null;
          publication_status?: PublicationStatus;
          status?: ActivityStatus;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          category?: string;
          start_time?: string;
          end_time?: string;
          venue_id?: string | null;
          venue_name?: string;
          poster_url?: string | null;
          poster_storage_path?: string | null;
          publication_status?: PublicationStatus;
          status?: ActivityStatus;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      tournaments: {
        Row: {
          id: string;
          title: string;
          sport_type: string;
          format: TournamentFormat;
          rules: string | null;
          venue_id: string | null;
          start_date: string;
          end_date: string | null;
          qualification_slots: number;
          publication_status: PublicationStatus;
          status: ActivityStatus;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          sport_type: string;
          format: TournamentFormat;
          rules?: string | null;
          venue_id?: string | null;
          start_date: string;
          end_date?: string | null;
          qualification_slots?: number;
          publication_status?: PublicationStatus;
          status?: ActivityStatus;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          sport_type?: string;
          format?: TournamentFormat;
          rules?: string | null;
          venue_id?: string | null;
          start_date?: string;
          end_date?: string | null;
          qualification_slots?: number;
          publication_status?: PublicationStatus;
          status?: ActivityStatus;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      teams: {
        Row: {
          id: string;
          tournament_id: string;
          name: string;
          organization: string | null;
          logo_url: string | null;
          logo_storage_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tournament_id: string;
          name: string;
          organization?: string | null;
          logo_url?: string | null;
          logo_storage_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tournament_id?: string;
          name?: string;
          organization?: string | null;
          logo_url?: string | null;
          logo_storage_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      matches: {
        Row: {
          id: string;
          tournament_id: string;
          round_number: number;
          match_number: number;
          bracket_type: BracketType;
          bracket_node_id: string | null;
          series_format: SeriesFormat;
          custom_best_of_target: number | null;
          team_a_id: string | null;
          team_b_id: string | null;
          team_a_wins: number;
          team_b_wins: number;
          winner_team_id: string | null;
          loser_team_id: string | null;
          scheduled_time: string | null;
          estimated_duration_minutes: number;
          scheduled_end_time: string | null;
          venue_id: string | null;
          publication_status: PublicationStatus;
          status: MatchStatus;
          cancellation_reason: string | null;
          is_draw: boolean;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tournament_id: string;
          round_number?: number;
          match_number?: number;
          bracket_type?: BracketType;
          bracket_node_id?: string | null;
          series_format?: SeriesFormat;
          custom_best_of_target?: number | null;
          team_a_id?: string | null;
          team_b_id?: string | null;
          team_a_wins?: number;
          team_b_wins?: number;
          winner_team_id?: string | null;
          loser_team_id?: string | null;
          scheduled_time?: string | null;
          estimated_duration_minutes?: number;
          venue_id?: string | null;
          publication_status?: PublicationStatus;
          status?: MatchStatus;
          cancellation_reason?: string | null;
          is_draw?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tournament_id?: string;
          round_number?: number;
          match_number?: number;
          bracket_type?: BracketType;
          bracket_node_id?: string | null;
          series_format?: SeriesFormat;
          custom_best_of_target?: number | null;
          team_a_id?: string | null;
          team_b_id?: string | null;
          team_a_wins?: number;
          team_b_wins?: number;
          winner_team_id?: string | null;
          loser_team_id?: string | null;
          scheduled_time?: string | null;
          estimated_duration_minutes?: number;
          venue_id?: string | null;
          publication_status?: PublicationStatus;
          status?: MatchStatus;
          cancellation_reason?: string | null;
          is_draw?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      match_schedule_history: {
        Row: {
          id: string;
          match_id: string;
          previous_scheduled_time: string | null;
          new_scheduled_time: string | null;
          previous_venue_id: string | null;
          new_venue_id: string | null;
          reason: string | null;
          changed_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          match_id: string;
          previous_scheduled_time?: string | null;
          new_scheduled_time?: string | null;
          previous_venue_id?: string | null;
          new_venue_id?: string | null;
          reason?: string | null;
          changed_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          match_id?: string;
          previous_scheduled_time?: string | null;
          new_scheduled_time?: string | null;
          previous_venue_id?: string | null;
          new_venue_id?: string | null;
          reason?: string | null;
          changed_by?: string;
          created_at?: string;
        };
      };
      match_games: {
        Row: {
          id: string;
          match_id: string;
          game_number: number;
          team_a_score: number;
          team_b_score: number;
          winner_team_id: string | null;
          status: string;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          match_id: string;
          game_number?: number;
          team_a_score?: number;
          team_b_score?: number;
          winner_team_id?: string | null;
          status?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          match_id?: string;
          game_number?: number;
          team_a_score?: number;
          team_b_score?: number;
          winner_team_id?: string | null;
          status?: string;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      score_correction_history: {
        Row: {
          id: string;
          match_id: string;
          game_id: string | null;
          game_number: number;
          correction_type: string;
          previous_team_a_score: number;
          previous_team_b_score: number;
          updated_team_a_score: number;
          updated_team_b_score: number;
          previous_winner_team_id: string | null;
          updated_winner_team_id: string | null;
          previous_team_a_wins: number;
          previous_team_b_wins: number;
          updated_team_a_wins: number;
          updated_team_b_wins: number;
          corrected_by: string | null;
          admin_name: string;
          reason: string;
          corrected_at: string;
        };
        Insert: {
          id?: string;
          match_id: string;
          game_id?: string | null;
          game_number?: number;
          correction_type?: string;
          previous_team_a_score: number;
          previous_team_b_score: number;
          updated_team_a_score: number;
          updated_team_b_score: number;
          previous_winner_team_id?: string | null;
          updated_winner_team_id?: string | null;
          previous_team_a_wins?: number;
          previous_team_b_wins?: number;
          updated_team_a_wins?: number;
          updated_team_b_wins?: number;
          corrected_by?: string | null;
          admin_name?: string;
          reason: string;
          corrected_at?: string;
        };
        Update: {
          id?: string;
          match_id?: string;
          game_id?: string | null;
          game_number?: number;
          correction_type?: string;
          previous_team_a_score?: number;
          previous_team_b_score?: number;
          updated_team_a_score?: number;
          updated_team_b_score?: number;
          previous_winner_team_id?: string | null;
          updated_winner_team_id?: string | null;
          previous_team_a_wins?: number;
          previous_team_b_wins?: number;
          updated_team_a_wins?: number;
          updated_team_b_wins?: number;
          corrected_by?: string | null;
          admin_name?: string;
          reason?: string;
          corrected_at?: string;
        };
      };
      standings: {
        Row: {
          id: string;
          tournament_id: string;
          team_id: string;
          matches_played: number;
          wins: number;
          losses: number;
          draws: number;
          points: number;
          points_for: number;
          points_against: number;
          point_differential: number;
          rank: number | null;
          is_qualified: boolean;
          is_eliminated: boolean;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tournament_id: string;
          team_id: string;
          matches_played?: number;
          wins?: number;
          losses?: number;
          draws?: number;
          points?: number;
          points_for?: number;
          points_against?: number;
          point_differential?: number;
          rank?: number | null;
          is_qualified?: boolean;
          is_eliminated?: boolean;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tournament_id?: string;
          team_id?: string;
          matches_played?: number;
          wins?: number;
          losses?: number;
          draws?: number;
          points?: number;
          points_for?: number;
          points_against?: number;
          point_differential?: number;
          rank?: number | null;
          is_qualified?: boolean;
          is_eliminated?: boolean;
          updated_at?: string;
        };
      };
      tournament_awards: {
        Row: {
          id: string;
          tournament_id: string;
          title: string;
          team_id: string | null;
          recipient_name: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tournament_id: string;
          title: string;
          team_id?: string | null;
          recipient_name?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          tournament_id?: string;
          title?: string;
          team_id?: string | null;
          recipient_name?: string | null;
          created_at?: string;
        };
      };
      admin_activity_logs: {
        Row: {
          id: string;
          admin_id: string;
          admin_name: string;
          action: string;
          affected_record_type: string;
          affected_record_id: string | null;
          previous_values: Json | null;
          updated_values: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          admin_id: string;
          admin_name: string;
          action: string;
          affected_record_type: string;
          affected_record_id?: string | null;
          previous_values?: Json | null;
          updated_values?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          admin_id?: string;
          admin_name?: string;
          action?: string;
          affected_record_type?: string;
          affected_record_id?: string | null;
          previous_values?: Json | null;
          updated_values?: Json | null;
          created_at?: string;
        };
      };
      storage_deletion_queue: {
        Row: {
          id: string;
          bucket_id: 'event-posters' | 'team-logos';
          object_path: string;
          status: StorageQueueStatus;
          retry_count: number;
          error_message: string | null;
          created_at: string;
          processed_at: string | null;
        };
        Insert: {
          id?: string;
          bucket_id: 'event-posters' | 'team-logos';
          object_path: string;
          status?: StorageQueueStatus;
          retry_count?: number;
          error_message?: string | null;
          created_at?: string;
          processed_at?: string | null;
        };
        Update: {
          id?: string;
          bucket_id?: 'event-posters' | 'team-logos';
          object_path?: string;
          status?: StorageQueueStatus;
          retry_count?: number;
          error_message?: string | null;
          created_at?: string;
          processed_at?: string | null;
        };
      };
    };
    Functions: {
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      record_failed_login: {
        Args: { p_email: string };
        Returns: boolean;
      };
      reset_failed_logins: {
        Args: { p_user_id: string };
        Returns: void;
      };
      admin_unlock_account: {
        Args: { p_target_admin_id: string };
        Returns: void;
      };
      schedule_match_transactional: {
        Args: {
          p_match_id: string | null;
          p_tournament_id: string;
          p_venue_id: string | null;
          p_team_a_id: string | null;
          p_team_b_id: string | null;
          p_scheduled_time: string;
          p_estimated_duration_minutes?: number;
          p_reason?: string | null;
        };
        Returns: Json;
      };
      schedule_event_transactional: {
        Args: {
          p_event_id: string | null;
          p_title: string;
          p_venue_id: string | null;
          p_start_time: string;
          p_end_time: string;
        };
        Returns: Json;
      };
      cleanup_expired_records_25_days: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      delete_scheduled_match_mistake: {
        Args: {
          p_match_id: string;
          p_reason: string;
          p_admin_id?: string | null;
          p_admin_name?: string;
        };
        Returns: Json;
      };
    };
  };
}

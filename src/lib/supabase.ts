import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { resolveSupabaseUrl } from './supabaseUrl';

export type TimeControlId = '1+0' | '3+2' | '10+0' | 'none';

export interface ProfileRow {
  user_id: string;
  username: string;
  elo: number;
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
  created_at: string;
}

export interface FriendshipRow {
  id: string;
  user_id: string;
  friend_id: string;
  created_at: string;
  friend?: ProfileRow;
}

export interface GameRow {
  id: string;
  white_id: string;
  black_id: string;
  white_username: string;
  black_username: string;
  pgn: string;
  status: 'active' | 'finished' | 'aborted';
  current_turn: 'w' | 'b';
  time_control: TimeControlId;
  white_time_ms: number | null;
  black_time_ms: number | null;
  draw_offer_by: string | null;
  last_move_at: string;
  result: '1-0' | '0-1' | '1/2-1/2' | null;
  result_reason: string | null;
  created_at: string;
}

export interface GameInviteRow {
  id: string;
  from_user_id: string;
  to_user_id: string;
  from_username: string;
  time_control: TimeControlId;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled';
  game_id: string | null;
  created_at: string;
}

export interface AppDataRow {
  id: string;
  user_id: string;
  key: string;
  value: Record<string, unknown>;
  updated_at: string;
}

const rawEnvUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

export const resolvedSupabaseUrl = resolveSupabaseUrl(rawEnvUrl);

export const isSupabaseConfigured =
  Boolean(resolvedSupabaseUrl) &&
  Boolean(supabaseAnonKey && !supabaseAnonKey.includes('YOUR_SUPABASE_ANON_KEY'));

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(resolvedSupabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

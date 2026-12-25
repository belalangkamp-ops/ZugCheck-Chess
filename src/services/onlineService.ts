import {
  supabase,
  type FriendshipRow,
  type GameInviteRow,
  type GameRow,
  type ProfileRow,
  type TimeControlId,
} from '../lib/supabase';
import { toSupabaseError } from '../lib/supabaseError';
import { getTimeControl, LIVE_GAME_MAX_IDLE_MS } from '../game/chessRules';

function requireClient() {
  if (!supabase) {
    throw new Error(
      'Supabase ist noch nicht verbunden. Trage VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY ein und führe supabase/setup.sql aus.'
    );
  }
  return supabase;
}

function buildFallbackUsername(email: string | undefined, userId: string): string {
  const raw = (email?.split('@')[0] ?? 'spieler').replace(/[^A-Za-z0-9_.-]/g, '');
  const base = raw.length >= 3 ? raw.slice(0, 17) : 'spieler';
  const suffix = userId.replace(/-/g, '').slice(0, 6);
  return `${base}_${suffix}`;
}

export async function getCurrentSessionProfile(): Promise<ProfileRow | null> {
  if (!supabase) return null;

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  if (sessionErr) {
    throw toSupabaseError(sessionErr, 'Sitzung laden');
  }
  const user = sessionData.session?.user;
  if (!user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    throw toSupabaseError(error, 'Profil laden');
  }
  if (data) return data as ProfileRow;

  // Fallback for OAuth users if the auth trigger wasn't active when they first logged in
  const fallbackName = buildFallbackUsername(user.email, user.id);
  const { data: created, error: createErr } = await supabase
    .from('profiles')
    .insert({
      user_id: user.id,
      username: fallbackName,
      elo: 1200,
    })
    .select('*')
    .single();

  if (createErr) {
    throw toSupabaseError(createErr, 'OAuth-Profil anlegen');
  }
  return created as ProfileRow;
}

export async function signInWithGoogle(): Promise<void> {
  const client = requireClient();
  const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}`;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) {
    throw toSupabaseError(error, 'Google-Anmeldung');
  }
}

export async function signUpWithUsername(
  email: string,
  password: string,
  username: string
): Promise<ProfileRow> {
  const client = requireClient();
  const cleanName = username.trim();
  if (!/^[A-Za-z0-9_.-]{3,24}$/.test(cleanName)) {
    throw new Error('Benutzername muss 3–24 Zeichen lang sein (Buchstaben, Ziffern, _ . -).');
  }

  // Check uniqueness before signup
  const { data: existing, error: checkErr } = await client
    .from('profiles')
    .select('user_id')
    .ilike('username', cleanName)
    .maybeSingle();
  if (checkErr) {
    throw toSupabaseError(checkErr, 'Benutzernamen prüfen');
  }
  if (existing) {
    throw new Error('Dieser Benutzername ist bereits vergeben.');
  }

  const { data: authData, error: authErr } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { username: cleanName },
    },
  });
  if (authErr || !authData.user) {
    throw toSupabaseError(authErr ?? new Error('Registrierung fehlgeschlagen.'), 'Registrierung');
  }

  // Trigger handle_new_user_profile may have already created the profile; upsert/select cleanly
  const { data: existingOwn, error: fetchErr } = await client
    .from('profiles')
    .select('*')
    .eq('user_id', authData.user.id)
    .maybeSingle();

  if (fetchErr) {
    throw toSupabaseError(fetchErr, 'Profil abrufen');
  }
  if (existingOwn) {
    if (existingOwn.username !== cleanName) {
      const { data: renamed, error: renameErr } = await client
        .from('profiles')
        .update({ username: cleanName })
        .eq('user_id', authData.user.id)
        .select('*')
        .single();
      if (renameErr) {
        throw toSupabaseError(renameErr, 'Benutzername speichern');
      }
      return renamed as ProfileRow;
    }
    return existingOwn as ProfileRow;
  }

  const { data: profile, error: profErr } = await client
    .from('profiles')
    .insert({
      user_id: authData.user.id,
      username: cleanName,
      elo: 1200,
    })
    .select('*')
    .single();
  if (profErr) {
    throw toSupabaseError(profErr, 'Profil erstellen');
  }
  return profile as ProfileRow;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<ProfileRow> {
  const client = requireClient();
  const { data: authData, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !authData.user) {
    throw toSupabaseError(error ?? new Error('E-Mail oder Passwort ist nicht korrekt.'), 'Anmeldung');
  }
  const { data: profile, error: profErr } = await client
    .from('profiles')
    .select('*')
    .eq('user_id', authData.user.id)
    .maybeSingle();
  if (profErr) {
    throw toSupabaseError(profErr, 'Profil laden');
  }
  if (!profile) {
    throw new Error('Kein Profil für dieses Konto gefunden (prüfe supabase/setup.sql).');
  }
  return profile as ProfileRow;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw toSupabaseError(error, 'Abmeldung');
  }
}

export async function fetchFriends(myUserId: string): Promise<FriendshipRow[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('friendships')
    .select('id, user_id, friend_id, created_at, friend:profiles!friendships_friend_id_fkey(*)')
    .eq('user_id', myUserId)
    .order('created_at', { ascending: false });
  if (error) {
    throw toSupabaseError(error, 'Freunde laden');
  }
  return (data ?? []) as unknown as FriendshipRow[];
}

export async function addFriendByUsername(
  myUserId: string,
  exactUsername: string
): Promise<ProfileRow> {
  const client = requireClient();
  const clean = exactUsername.trim();
  if (!clean) {
    throw new Error('Bitte gib einen exakten Benutzernamen ein.');
  }

  const { data: target, error: findErr } = await client
    .from('profiles')
    .select('*')
    .eq('username', clean)
    .maybeSingle();

  if (findErr) {
    throw toSupabaseError(findErr, 'Spieler suchen');
  }
  if (!target) {
    throw new Error(`Kein Spieler mit dem Benutzernamen „${clean}“ gefunden.`);
  }
  if (target.user_id === myUserId) {
    throw new Error('Du kannst dich nicht selbst als Freund hinzufügen.');
  }

  const { error: insErr } = await client.from('friendships').insert({
    user_id: myUserId,
    friend_id: target.user_id,
  });
  if (insErr) {
    if (insErr.code === '23505') {
      console.error('[Supabase:Freund hinzufügen]', insErr);
      throw new Error(`[23505] „${target.username}“ ist bereits in deiner Freundesliste.`);
    }
    throw toSupabaseError(insErr, 'Freund hinzufügen');
  }
  return target as ProfileRow;
}

export async function removeFriend(friendshipId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('friendships').delete().eq('id', friendshipId);
  if (error) {
    throw toSupabaseError(error, 'Freund entfernen');
  }
}

export async function fetchLiveGames(): Promise<GameRow[]> {
  if (!supabase) return [];
  const cutoffIso = new Date(Date.now() - LIVE_GAME_MAX_IDLE_MS).toISOString();
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('status', 'active')
    .gte('last_move_at', cutoffIso)
    .order('last_move_at', { ascending: false })
    .limit(20);
  if (error) {
    throw toSupabaseError(error, 'Laufende Spiele laden');
  }
  return (data ?? []) as GameRow[];
}

export async function joinMatchmaking(timeControl: TimeControlId): Promise<GameRow | null> {
  const client = requireClient();
  const { data, error } = await client.rpc('join_matchmaking_and_pair', {
    p_time_control: timeControl,
  });
  if (error) {
    throw toSupabaseError(error, 'Matchmaking');
  }
  return (data as GameRow | null) ?? null;
}

export async function leaveMatchmaking(myUserId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('matchmaking_queue')
    .delete()
    .eq('user_id', myUserId);
  if (error) {
    throw toSupabaseError(error, 'Warteschlange verlassen');
  }
}

export async function sendGameInvite(
  me: ProfileRow,
  friendId: string,
  timeControl: TimeControlId = '10+0'
): Promise<GameInviteRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('game_invites')
    .insert({
      from_user_id: me.user_id,
      to_user_id: friendId,
      from_username: me.username,
      time_control: timeControl,
      status: 'pending',
    })
    .select('*')
    .single();
  if (error) {
    throw toSupabaseError(error, 'Einladung senden');
  }
  return data as GameInviteRow;
}

export async function fetchPendingInvites(myUserId: string): Promise<GameInviteRow[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('game_invites')
    .select('*')
    .eq('to_user_id', myUserId)
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) {
    throw toSupabaseError(error, 'Einladungen laden');
  }
  return (data ?? []) as GameInviteRow[];
}

export async function acceptGameInvite(
  invite: GameInviteRow,
  me: ProfileRow
): Promise<GameRow> {
  const client = requireClient();
  const preset = getTimeControl(invite.time_control);
  const meIsWhite = Math.random() < 0.5;

  const { data: game, error: gameErr } = await client
    .from('games')
    .insert({
      white_id: meIsWhite ? me.user_id : invite.from_user_id,
      black_id: meIsWhite ? invite.from_user_id : me.user_id,
      white_username: meIsWhite ? me.username : invite.from_username,
      black_username: meIsWhite ? invite.from_username : me.username,
      pgn: '',
      status: 'active',
      current_turn: 'w',
      time_control: invite.time_control,
      white_time_ms: preset.initialMs,
      black_time_ms: preset.initialMs,
      last_move_at: new Date().toISOString(),
    })
    .select('*')
    .single();

  if (gameErr || !game) {
    throw toSupabaseError(gameErr ?? new Error('Partie konnte nicht erstellt werden.'), 'Einladung annehmen');
  }

  const { error: invErr } = await client
    .from('game_invites')
    .update({ status: 'accepted', game_id: game.id })
    .eq('id', invite.id);
  if (invErr) {
    throw toSupabaseError(invErr, 'Einladungsstatus aktualisieren');
  }

  return game as GameRow;
}

export async function declineGameInvite(inviteId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('game_invites')
    .update({ status: 'declined' })
    .eq('id', inviteId);
  if (error) {
    throw toSupabaseError(error, 'Einladung ablehnen');
  }
}

export async function pushGameUpdate(
  gameId: string,
  patch: Partial<
    Pick<
      GameRow,
      | 'pgn'
      | 'current_turn'
      | 'status'
      | 'white_time_ms'
      | 'black_time_ms'
      | 'draw_offer_by'
      | 'result'
      | 'result_reason'
      | 'last_move_at'
    >
  >
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('games')
    .update({
      ...patch,
      last_move_at: patch.last_move_at ?? new Date().toISOString(),
    })
    .eq('id', gameId);
  if (error) {
    throw toSupabaseError(error, 'Spielstand aktualisieren');
  }
}

export async function fetchProfileById(userId: string): Promise<ProfileRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    throw toSupabaseError(error, 'Profil laden');
  }
  return (data as ProfileRow | null) ?? null;
}

export async function updateOwnProfileRating(
  userId: string,
  patch: Pick<ProfileRow, 'elo' | 'games_played' | 'wins' | 'losses' | 'draws'>
): Promise<ProfileRow> {
  const client = requireClient();
  const { data, error } = await client
    .from('profiles')
    .update({
      elo: patch.elo,
      games_played: patch.games_played,
      wins: patch.wins,
      losses: patch.losses,
      draws: patch.draws,
    })
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) {
    throw toSupabaseError(error, 'Elo-Wert speichern');
  }
  return data as ProfileRow;
}


import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  Eye,
  Globe,
  RefreshCw,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  isSupabaseConfigured,
  type FriendshipRow,
  type GameInviteRow,
  type GameRow,
  type ProfileRow,
} from '../lib/supabase';
import {
  acceptGameInvite,
  addFriendByUsername,
  declineGameInvite,
  fetchFriends,
  fetchLiveGames,
  fetchPendingInvites,
  removeFriend,
  sendGameInvite,
} from '../services/onlineService';
import { countMovesFromPgn } from '../game/chessRules';

interface HomeViewProps {
  profile: ProfileRow | null;
  onOpenBot: () => void;
  onOpenOnline: () => void;
  onOpenAnalysis: () => void;
  onOpenAuth: () => void;
  onSpectateGame: (game: GameRow) => void;
  onJoinOnlineGame: (game: GameRow) => void;
}

/**
 * Main start page with two prominent CTAs (Bot / Online), Friends management
 * by exact username, and real-time active games list for live spectating.
 */
export function HomeView({
  profile,
  onOpenBot,
  onOpenOnline,
  onOpenAnalysis,
  onOpenAuth,
  onSpectateGame,
  onJoinOnlineGame,
}: HomeViewProps) {
  const [friendQuery, setFriendQuery] = useState('');
  const [friends, setFriends] = useState<FriendshipRow[]>([]);
  const [isLoadingFriends, setIsLoadingFriends] = useState(false);
  const [isSyncingFriendAction, setIsSyncingFriendAction] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [invites, setInvites] = useState<GameInviteRow[]>([]);
  const [liveGames, setLiveGames] = useState<GameRow[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const refreshLive = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    setLoadingLive(true);
    setLiveError(null);
    try {
      const list = await fetchLiveGames();
      setLiveGames(list);
    } catch (err) {
      setLiveError(
        err instanceof Error ? err.message : 'Laufende Spiele konnten nicht geladen werden.'
      );
    } finally {
      setLoadingLive(false);
    }
  }, []);

  useEffect(() => {
    void refreshLive();
    if (!isSupabaseConfigured) return;
    const timer = window.setInterval(() => {
      void refreshLive();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [refreshLive]);

  useEffect(() => {
    if (!profile || !isSupabaseConfigured) {
      setFriends([]);
      setInvites([]);
      return;
    }

    let cancelled = false;
    const loadSocial = async () => {
      setIsLoadingFriends(true);
      try {
        const [friendList, inviteList] = await Promise.all([
          fetchFriends(profile.user_id),
          fetchPendingInvites(profile.user_id),
        ]);
        if (!cancelled) {
          setFriends(friendList);
          setInvites(inviteList);
        }
      } catch (err) {
        if (!cancelled) {
          setFriendFeedback({
            type: 'err',
            text:
              err instanceof Error
                ? err.message
                : 'Freunde oder Einladungen konnten nicht geladen werden.',
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoadingFriends(false);
        }
      }
    };

    void loadSocial();
    return () => {
      cancelled = true;
    };
  }, [profile]);

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFriendFeedback(null);
    if (!profile) {
      onOpenAuth();
      return;
    }
    setIsSyncingFriendAction(true);
    try {
      const added = await addFriendByUsername(profile.user_id, friendQuery);
      setFriendQuery('');
      setFriendFeedback({
        type: 'ok',
        text: `„${added.username}“ wurde hinzugefügt.`,
      });
      const updated = await fetchFriends(profile.user_id);
      setFriends(updated);
    } catch (err) {
      setFriendFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Fehler beim Hinzufügen.',
      });
    } finally {
      setIsSyncingFriendAction(false);
    }
  };

  const handleRemoveFriend = async (id: string) => {
    if (!profile) return;
    setFriendFeedback(null);
    setIsSyncingFriendAction(true);
    try {
      await removeFriend(id);
      setFriends((prev) => prev.filter((f) => f.id !== id));
    } catch (err) {
      setFriendFeedback({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Freund konnte nicht entfernt werden.',
      });
    } finally {
      setIsSyncingFriendAction(false);
    }
  };

  const handleInviteFriend = async (friend: ProfileRow) => {
    if (!profile) return;
    setFriendFeedback(null);
    setIsSyncingFriendAction(true);
    try {
      await sendGameInvite(profile, friend.user_id, '10+0');
      setFriendFeedback({
        type: 'ok',
        text: `Einladung an „${friend.username}“ gesendet (10+0).`,
      });
    } catch (err) {
      setFriendFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Einladung fehlgeschlagen.',
      });
    } finally {
      setIsSyncingFriendAction(false);
    }
  };

  const handleAcceptInvite = async (invite: GameInviteRow) => {
    if (!profile) return;
    setFriendFeedback(null);
    setIsSyncingFriendAction(true);
    try {
      const game = await acceptGameInvite(invite, profile);
      setInvites((prev) => prev.filter((i) => i.id !== invite.id));
      onJoinOnlineGame(game);
    } catch (err) {
      setFriendFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Annehmen fehlgeschlagen.',
      });
    } finally {
      setIsSyncingFriendAction(false);
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    setFriendFeedback(null);
    setIsSyncingFriendAction(true);
    try {
      await declineGameInvite(inviteId);
      setInvites((prev) => prev.filter((i) => i.id !== inviteId));
    } catch (err) {
      setFriendFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Ablehnen fehlgeschlagen.',
      });
    } finally {
      setIsSyncingFriendAction(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero / Primary Mode Selection */}
      <section aria-labelledby="home-heading" className="space-y-6">
        <div className="max-w-2xl">
          <h1
            id="home-heading"
            className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F2F5F0] [text-wrap:balance]"
          >
            Spielen, zuschauen und präzise analysieren
          </h1>
          <p className="text-sm sm:text-base text-[#9AA4B2] mt-2">
            Fordere Stockfish mit eigener Ganzzahl-Elo heraus, spiele live online oder prüfe jede Partie Zug für Zug direkt im Browser.
          </p>
        </div>

        {/* Two Large Primary Action Buttons */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={onOpenBot}
            className="group flex flex-col justify-between gap-6 p-6 rounded-[4px] border border-[#354032] bg-[#1E251C] text-left hover:border-[#7FA650] hover:bg-[#232C20] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#7FA650] text-[#111510]">
                <Bot className="w-6 h-6" aria-hidden="true" />
              </div>
              <span className="font-mono text-xs text-[#9AB87A]">Elo 100–3190</span>
            </div>
            <div>
              <div className="font-display text-2xl font-bold text-[#F2F5F0]">
                Gegen Bot spielen
              </div>
              <p className="text-sm text-[#B3C2AB] mt-1">
                Frei wählbare Ganzzahl-Elo, eigene Farbe, Schachuhr und direkte Auswertung nach Partieende.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenOnline}
            className="group flex flex-col justify-between gap-6 p-6 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-left hover:border-[#5C9BE6] hover:bg-[#1E232B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5C9BE6]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center justify-center w-11 h-11 rounded-[4px] bg-[#263242] text-[#7FB3F0]">
                <Globe className="w-6 h-6" aria-hidden="true" />
              </div>
              <span className="font-mono text-xs text-[#8B94A3]">Echtzeit · Matchmaking</span>
            </div>
            <div>
              <div className="font-display text-2xl font-bold text-[#F2F5F0]">
                Online spielen
              </div>
              <p className="text-sm text-[#9AA4B2] mt-1">
                Automatische Gegnersuche über Supabase Realtime inklusive Live-Zuschauer-Modus.
              </p>
            </div>
          </button>
        </div>

        {/* Quiet direct link to standalone Game Review */}
        <div className="flex items-center justify-between gap-4 pt-1 border-b border-[#22272F] pb-5">
          <div className="text-sm text-[#9AA4B2]">
            Bereits eine PGN von Chess.com oder Lichess parat?
          </div>
          <button
            type="button"
            onClick={onOpenAnalysis}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-xs font-medium text-[#E8ECF1] hover:bg-[#22272F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#7FA650]" aria-hidden="true" />
            Partie analysieren
          </button>
        </div>
      </section>

      {/* Friends & Live Spectating Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Friends Area */}
        <section
          aria-labelledby="friends-heading"
          className="rounded-[4px] border border-[#262B33] bg-[#181B20] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="friends-heading"
              className="font-display text-base font-semibold text-[#F0F3F7]"
            >
              Freunde
            </h2>
            {!profile && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="text-xs font-medium text-[#7FA650] hover:underline whitespace-nowrap"
              >
                Anmelden
              </button>
            )}
          </div>

          <form onSubmit={handleAddFriend} className="flex gap-2">
            <label htmlFor="friend-search" className="sr-only">
              Exakter Benutzername
            </label>
            <input
              id="friend-search"
              type="text"
              value={friendQuery}
              onChange={(e) => setFriendQuery(e.target.value)}
              disabled={isSyncingFriendAction}
              placeholder="Exakten Benutzernamen suchen…"
              className="flex-1 min-w-0 rounded-[4px] border border-[#2D333D] bg-[#121417] px-3 py-2 text-sm text-[#E8ECF1] placeholder-[#5C6675] focus:border-[#7FA650] focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={isSyncingFriendAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#354032] bg-[#20271E] text-xs font-medium text-[#D7E6D1] hover:bg-[#2A3327] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              Hinzufügen
            </button>
          </form>

          {friendFeedback && (
            <div
              role="status"
              className={`text-xs break-words ${
                friendFeedback.type === 'ok' ? 'text-[#81B64C]' : 'text-[#F0A4A2]'
              }`}
            >
              {friendFeedback.text}
            </div>
          )}

          {/* Pending incoming game invites */}
          {invites.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#22272F]">
              <div className="text-xs font-medium text-[#9AA4B2]">
                Offene Einladungen
              </div>
              {invites.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-[4px] bg-[#14171C] text-xs"
                >
                  <span className="text-[#E8ECF1] truncate">
                    <strong>{inv.from_username}</strong> · {inv.time_control}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isSyncingFriendAction}
                      onClick={() => void handleAcceptInvite(inv)}
                      className="px-2.5 py-1 rounded-[3px] bg-[#7FA650] text-[#111510] font-semibold hover:bg-[#8FB85C] disabled:opacity-60"
                    >
                      Annehmen
                    </button>
                    <button
                      type="button"
                      disabled={isSyncingFriendAction}
                      onClick={() => void handleDeclineInvite(inv.id)}
                      className="px-2 py-1 rounded-[3px] border border-[#2D333D] text-[#9AA4B2] hover:text-[#E8ECF1] disabled:opacity-60"
                    >
                      Ablehnen
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {!isSupabaseConfigured ? (
            <p className="text-xs text-[#8B94A3] leading-relaxed">
              Freundesliste und Direkteinladungen sind bereit für Supabase. Hinterlege{' '}
              <span className="font-mono text-[#C6CDD8]">VITE_SUPABASE_URL</span> und{' '}
              <span className="font-mono text-[#C6CDD8]">VITE_SUPABASE_ANON_KEY</span> sowie{' '}
              <span className="font-mono text-[#C6CDD8]">supabase/setup.sql</span>, um Konten und Freundschaften live zu nutzen.
            </p>
          ) : !profile ? (
            <p className="text-xs text-[#8B94A3]">
              Melde dich an, um per exaktem Benutzernamen Freunde hinzuzufügen und direkt herauszufordern.
            </p>
          ) : isLoadingFriends ? (
            <p className="text-xs text-[#8B94A3]">Lade Freunde…</p>
          ) : friends.length === 0 ? (
            <p className="text-xs text-[#8B94A3]">
              Noch keine Freunde in deiner Liste.
            </p>
          ) : (
            <ul className="divide-y divide-[#22272F]">
              {friends.map((row) => {
                const fr = row.friend;
                if (!fr) return null;
                return (
                  <li
                    key={row.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[#E8ECF1] truncate">
                        {fr.username}
                      </div>
                      <div className="font-mono text-xs text-[#7E8794]">
                        Elo {fr.elo} · {fr.games_played} Partien
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isSyncingFriendAction}
                        onClick={() => void handleInviteFriend(fr)}
                        className="px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs text-[#D6DCE5] hover:border-[#7FA650] hover:text-[#F2F5F0] disabled:opacity-60"
                      >
                        Einladen
                      </button>
                      <button
                        type="button"
                        disabled={isSyncingFriendAction}
                        onClick={() => void handleRemoveFriend(row.id)}
                        aria-label={`${fr.username} entfernen`}
                        className="p-1.5 rounded-[4px] text-[#7E8794] hover:text-[#E06C75] hover:bg-[#241616] disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Live Games / Spectator List */}
        <section
          aria-labelledby="live-games-heading"
          className="rounded-[4px] border border-[#262B33] bg-[#181B20] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <h2
              id="live-games-heading"
              className="font-display text-base font-semibold text-[#F0F3F7]"
            >
              Laufende Spiele
            </h2>
            {isSupabaseConfigured && (
              <button
                type="button"
                onClick={() => void refreshLive()}
                disabled={loadingLive}
                aria-label="Laufende Spiele aktualisieren"
                className="inline-flex items-center gap-1 text-xs text-[#8B94A3] hover:text-[#E8ECF1] disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingLive ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Aktualisieren
              </button>
            )}
          </div>

          {liveError && (
            <div role="alert" className="text-xs text-[#F0A4A2] break-words">
              {liveError}
            </div>
          )}

          {!isSupabaseConfigured ? (
            <p className="text-xs text-[#8B94A3] leading-relaxed">
              Aktuell keine Live-Verbindung konfiguriert. Sobald Supabase verbunden ist, erscheinen hier automatisch alle aktiven Online-Partien (inaktive Partien ohne Zug in den letzten 5 Minuten werden ausgeblendet).
            </p>
          ) : liveGames.length === 0 && !liveError ? (
            <p className="text-xs text-[#8B94A3]">
              Zurzeit laufen keine aktiven Online-Partien.
            </p>
          ) : (
            <ul className="divide-y divide-[#22272F]">
              {liveGames.map((g) => {
                const moveCount = countMovesFromPgn(g.pgn);
                return (
                  <li key={g.id} className="py-1.5">
                    <button
                      type="button"
                      onClick={() => onSpectateGame(g)}
                      className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-[4px] text-left hover:bg-[#1F242B] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#E8ECF1] truncate">
                          {g.white_username} vs. {g.black_username}
                        </div>
                        <div className="font-mono text-xs text-[#8B94A3]">
                          Zug {moveCount} · {g.time_control === 'none' ? 'Ohne Uhr' : g.time_control}
                        </div>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#7FA650] whitespace-nowrap shrink-0">
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        Zuschauen
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

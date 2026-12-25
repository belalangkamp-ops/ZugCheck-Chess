import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol } from 'chess.js';
import { Flag, Handshake, Loader2, RotateCw } from 'lucide-react';
import {
  isSupabaseConfigured,
  supabase,
  type GameRow,
  type ProfileRow,
  type TimeControlId,
} from '../lib/supabase';
import {
  joinMatchmaking,
  leaveMatchmaking,
  pushGameUpdate,
} from '../services/onlineService';
import {
  detectGameOutcome,
  exportGamePgn,
  formatClockMs,
  getTimeControl,
  TIME_CONTROLS,
  type GameOutcome,
} from '../game/chessRules';
import {
  fetchProfileById,
  updateOwnProfileRating,
} from '../services/onlineService';
import { computeNextProfileStats, DEFAULT_ELO, outcomeToEloScore } from '../game/elo';
import { getChessMoveSoundType, playChessSound } from '../utils/sound';
import { PlayableBoard } from './PlayableBoard';
import { GameResultOverlay } from './GameResultOverlay';

interface OnlineGameViewProps {
  profile: ProfileRow | null;
  initialGame?: GameRow | null;
  soundEnabled: boolean;
  onRequireAuth: () => void;
  onProfileUpdated?: (profile: ProfileRow) => void;
  onAnalyzePgn: (pgn: string, ownColor?: Color) => void;
  onBackHome: () => void;
}

export function OnlineGameView({
  profile,
  initialGame = null,
  soundEnabled,
  onRequireAuth,
  onProfileUpdated,
  onAnalyzePgn,
  onBackHome,
}: OnlineGameViewProps) {
  const [timeControlId, setTimeControlId] = useState<TimeControlId>('10+0');
  const [searching, setSearching] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [game, setGame] = useState<GameRow | null>(initialGame);
  const [flipped, setFlipped] = useState(false);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);

  const chess = useMemo(() => {
    const c = new Chess();
    if (game?.pgn) {
      try {
        c.loadPgn(game.pgn, { strict: false });
      } catch {
        // ignore invalid partial PGN
      }
    }
    return c;
  }, [game?.pgn]);

  const myColor: Color | null = useMemo(() => {
    if (!game || !profile) return null;
    if (game.white_id === profile.user_id) return 'w';
    if (game.black_id === profile.user_id) return 'b';
    return null;
  }, [game, profile]);

  useEffect(() => {
    if (myColor === 'b') setFlipped(true);
    else if (myColor === 'w') setFlipped(false);
  }, [myColor]);

  const lastMove = useMemo(() => {
    const hist = chess.history({ verbose: true });
    const last = hist[hist.length - 1];
    return last ? { from: last.from, to: last.to } : null;
  }, [chess]);

  const prevGameIdRef = useRef<string | null>(initialGame?.id ?? null);
  const prevMovesLenRef = useRef(0);

  // Sync game state and sound on remote & local updates
  useEffect(() => {
    if (!game) {
      prevGameIdRef.current = null;
      prevMovesLenRef.current = 0;
      return;
    }
    const hist = chess.history({ verbose: true });
    const len = hist.length;
    if (prevGameIdRef.current !== game.id) {
      prevGameIdRef.current = game.id;
      prevMovesLenRef.current = len;
    } else if (len > prevMovesLenRef.current) {
      const latest = hist[len - 1];
      playChessSound(latest ? getChessMoveSoundType(latest) : 'move', soundEnabled);
      prevMovesLenRef.current = len;
    } else {
      prevMovesLenRef.current = len;
    }

    if (game.status === 'finished' && game.result) {
      const winner: 'w' | 'b' | 'draw' =
        game.result === '1-0' ? 'w' : game.result === '0-1' ? 'b' : 'draw';
      setOutcome({
        result: game.result,
        winner,
        reason: game.result_reason || 'Partie beendet',
      });
    } else {
      const detected = detectGameOutcome(chess);
      if (detected) setOutcome(detected);
    }
  }, [game, chess, soundEnabled]);

  // Quietly calculate & save personal Elo once per finished online game
  useEffect(() => {
    if (!game || !profile || !outcome) return;
    if (game.status !== 'finished') return;
    const isWhite = game.white_id === profile.user_id;
    const isBlack = game.black_id === profile.user_id;
    if (!isWhite && !isBlack) return;
    if (chess.history().length < 2) return;

    const storageKey = `zugcheck_rated_games_${profile.user_id}`;
    let ratedIds: string[] = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) ratedIds = JSON.parse(raw) as string[];
    } catch {
      ratedIds = [];
    }
    if (ratedIds.includes(game.id)) return;

    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...ratedIds, game.id]));
    } catch {
      // continue even if localStorage is blocked
    }

    const playerColor: Color = isWhite ? 'w' : 'b';
    const opponentId = isWhite ? game.black_id : game.white_id;
    const score = outcomeToEloScore(outcome.winner, playerColor);

    void fetchProfileById(opponentId)
      .then((opponent) => {
        const opponentElo = opponent?.elo ?? DEFAULT_ELO;
        const { patch } = computeNextProfileStats(profile, opponentElo, score);
        return updateOwnProfileRating(profile.user_id, patch);
      })
      .then((updated) => onProfileUpdated?.(updated))
      .catch(() => {
        // Keep UI quiet on offline/storage failures
      });
  }, [chess, game, onProfileUpdated, outcome, profile]);

  // Listen for matchmaking pairing via Supabase Realtime
  useEffect(() => {
    if (!searching || !profile || !supabase) return;

    const channel = supabase
      .channel(`matchmaking-${profile.user_id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'games' },
        (payload) => {
          const created = payload.new as GameRow;
          if (
            created.white_id === profile.user_id ||
            created.black_id === profile.user_id
          ) {
            setSearching(false);
            setGame(created);
          }
        }
      )
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[Supabase:Matchmaking-Realtime]', status, err);
          setError(
            `Echtzeit-Verbindung (${status}): ${err?.message ?? 'Bitte prüfe Realtime in supabase/setup.sql.'}`
          );
        }
      });

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [searching, profile]);

  // Subscribe to live moves for the active game
  useEffect(() => {
    if (!game?.id || !supabase) return;

    const channel = supabase
      .channel(`game-play-${game.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'games',
          filter: `id=eq.${game.id}`,
        },
        (payload) => {
          const updated = payload.new as GameRow;
          setGame(updated);
        }
      )
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[Supabase:Game-Realtime]', status, err);
          setError(
            `Echtzeit-Verbindung (${status}): ${err?.message ?? 'Verbindung unterbrochen.'}`
          );
        }
      });

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [game?.id]);

  // Ensure leaving queue cleanly on unmount
  useEffect(() => {
    return () => {
      if (searching && profile) {
        void leaveMatchmaking(profile.user_id).catch((err) => {
          console.error('[Supabase:Cleanup-Queue]', err);
        });
      }
    };
  }, [searching, profile]);

  const handleFindMatch = async () => {
    if (!profile) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSearching(true);
    setIsSyncing(true);
    try {
      const matched = await joinMatchmaking(timeControlId);
      if (matched) {
        setSearching(false);
        setGame(matched);
      }
    } catch (err) {
      setSearching(false);
      setError(err instanceof Error ? err.message : 'Matchmaking fehlgeschlagen.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCancelSearch = async () => {
    setSearching(false);
    if (!profile) return;
    setIsSyncing(true);
    try {
      await leaveMatchmaking(profile.user_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Warteschlange konnte nicht verlassen werden.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleMove = useCallback(
    async (from: string, to: string, promotion?: PieceSymbol) => {
      if (!game || !profile || myColor === null || outcome) return;
      const next = new Chess();
      if (game.pgn) next.loadPgn(game.pgn, { strict: false });
      if (next.turn() !== myColor) return;

      const moved = next.move({ from, to, promotion });
      if (!moved) return;

      const preset = getTimeControl(game.time_control);
      const nextWhiteTime =
        myColor === 'w' && game.white_time_ms !== null
          ? game.white_time_ms + preset.incrementMs
          : game.white_time_ms;
      const nextBlackTime =
        myColor === 'b' && game.black_time_ms !== null
          ? game.black_time_ms + preset.incrementMs
          : game.black_time_ms;

      const detected = detectGameOutcome(next);
      const updatedPgn = next.pgn();

      // Optimistic local update
      setGame((prev) =>
        prev
          ? {
              ...prev,
              pgn: updatedPgn,
              current_turn: next.turn(),
              white_time_ms: nextWhiteTime,
              black_time_ms: nextBlackTime,
              draw_offer_by: null,
              status: detected ? 'finished' : 'active',
              result: detected?.result ?? null,
              result_reason: detected?.reason ?? null,
            }
          : prev
      );

      setIsSyncing(true);
      setError(null);
      try {
        await pushGameUpdate(game.id, {
          pgn: updatedPgn,
          current_turn: next.turn(),
          white_time_ms: nextWhiteTime,
          black_time_ms: nextBlackTime,
          draw_offer_by: null,
          ...(detected
            ? {
                status: 'finished',
                result: detected.result,
                result_reason: detected.reason,
              }
            : {}),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Zug konnte nicht übertragen werden.');
      } finally {
        setIsSyncing(false);
      }
    },
    [game, profile, myColor, outcome]
  );

  const handleResign = async () => {
    if (!game || myColor === null || outcome) return;
    const result = myColor === 'w' ? '0-1' : '1-0';
    setIsSyncing(true);
    setError(null);
    try {
      await pushGameUpdate(game.id, {
        status: 'finished',
        result,
        result_reason: 'Aufgabe',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aufgabe konnte nicht gespeichert werden.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleOfferOrAcceptDraw = async () => {
    if (!game || !profile || outcome) return;
    setIsSyncing(true);
    setError(null);
    try {
      if (game.draw_offer_by && game.draw_offer_by !== profile.user_id) {
        await pushGameUpdate(game.id, {
          status: 'finished',
          result: '1/2-1/2',
          result_reason: 'Remis vereinbart',
          draw_offer_by: null,
        });
      } else {
        await pushGameUpdate(game.id, { draw_offer_by: profile.user_id });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Remis-Aktion fehlgeschlagen.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAnalyze = () => {
    if (!game) return;
    const pgn = exportGamePgn(
      chess,
      game.white_username,
      game.black_username,
      outcome,
      'Online-Partie'
    );
    onAnalyzePgn(pgn, myColor ?? undefined);
  };

  // Setup / Matchmaking Lobby
  if (!game) {
    return (
      <section
        aria-labelledby="online-lobby-heading"
        className="studio-panel max-w-xl mx-auto rounded-2xl p-6 sm:p-7 space-y-5"
      >
        <div>
          <h1
            id="online-lobby-heading"
            className="font-display text-2xl font-bold text-[#F6F8FC] tracking-tight"
          >
            Online spielen
          </h1>
          <p className="text-sm text-[#9AA4B8] mt-1">
            Sobald ein zweiter Spieler die gleiche Bedenkzeit sucht, startet eure Partie automatisch.
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <div className="studio-well rounded-xl p-4 space-y-2 text-sm text-[#C8D1E2]">
            <p className="font-medium text-[#F6F8FC]">
              Supabase ist noch nicht konfiguriert
            </p>
            <p className="text-xs text-[#9AA4B8] leading-relaxed">
              Die Echtzeit-Warteschlange (<span className="font-mono">matchmaking_queue</span>), Partien (<span className="font-mono">games</span>) und das Matchmaking-RPC liegen vollständig vorbereitet in <span className="font-mono text-[#E0E7FF]">supabase/setup.sql</span>. Hinterlege <span className="font-mono text-[#E0E7FF]">VITE_SUPABASE_URL</span> und <span className="font-mono text-[#E0E7FF]">VITE_SUPABASE_ANON_KEY</span> in deiner <span className="font-mono">.env</span> (bzw. GitHub Actions Variable/Secret), um live zu spielen.
            </p>
          </div>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#9AA4B8]">
                Bedenkzeit
              </legend>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIME_CONTROLS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    disabled={searching}
                    aria-pressed={timeControlId === tc.id}
                    onClick={() => setTimeControlId(tc.id)}
                    className={`py-2 rounded-xl border font-mono text-xs font-semibold transition-all disabled:opacity-60 ${
                      timeControlId === tc.id
                        ? 'border-[#8B5CF6]/70 bg-gradient-to-r from-[#4285F4]/25 to-[#8B5CF6]/25 text-[#F6F8FC]'
                        : 'border-white/[0.08] bg-white/[0.03] text-[#C8D1E2] hover:border-white/20'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {error && (
              <div role="alert" className="text-xs text-[#FCA5A5]">
                {error}
              </div>
            )}

            {!searching ? (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void handleFindMatch()}
                className="rgb-btn-primary w-full py-3 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                {profile ? 'Gegner suchen' : 'Anmelden & Gegner suchen'}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 py-3 rounded-xl border border-[#6366F1]/45 bg-[#4285F4]/12 text-sm text-[#E0E7FF]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#7DD3FC]" aria-hidden="true" />
                  Suche nach einem Gegner ({timeControlId})…
                </div>
                <button
                  type="button"
                  onClick={() => void handleCancelSearch()}
                  className="w-full py-2 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-medium text-[#DCE3F0] hover:bg-white/[0.09] transition-colors"
                >
                  Suche abbrechen
                </button>
              </div>
            )}
          </>
        )}
      </section>
    );
  }

  const hist = chess.history();
  const moveRows: Array<{ num: number; w: string; b?: string }> = [];
  for (let i = 0; i < hist.length; i += 2) {
    moveRows.push({ num: i / 2 + 1, w: hist[i], b: hist[i + 1] });
  }

  const topIsWhite = flipped;
  const topName = topIsWhite ? game.white_username : game.black_username;
  const bottomName = topIsWhite ? game.black_username : game.white_username;
  const topClock = topIsWhite ? game.white_time_ms : game.black_time_ms;
  const bottomClock = topIsWhite ? game.black_time_ms : game.white_time_ms;

  const opponentOfferedDraw =
    Boolean(game.draw_offer_by) &&
    profile !== null &&
    game.draw_offer_by !== profile.user_id;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      <div className="w-full max-w-[600px] mx-auto lg:mx-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#F2F4F9] truncate">
            {topName}
          </span>
          <span className="studio-well font-mono text-sm font-semibold px-3 py-1 rounded-lg text-[#F2F4F9]">
            {formatClockMs(topClock)}
          </span>
        </div>

        <PlayableBoard
          fen={chess.fen()}
          flipped={flipped}
          movableColor={outcome ? null : myColor}
          lastMove={lastMove}
          disabled={Boolean(outcome)}
          onMove={(f, t, p) => void handleMove(f, t, p)}
        />

        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#F2F4F9] truncate">
            {bottomName}
          </span>
          <span className="studio-well font-mono text-sm font-semibold px-3 py-1 rounded-lg text-[#F2F4F9]">
            {formatClockMs(bottomClock)}
          </span>
        </div>
      </div>

      <aside className="studio-panel flex flex-col rounded-2xl h-[440px] lg:h-[600px] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-black/20">
          <div className="text-sm font-semibold text-[#F6F8FC] truncate">
            {game.white_username} vs. {game.black_username}
          </div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Brett drehen"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-[#DCE3F0] hover:bg-white/[0.1] transition-colors"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            Drehen
          </button>
        </div>

        <div className="dark-scroll flex-1 overflow-y-auto px-3 py-2 font-mono text-xs space-y-0.5">
          {moveRows.map((r) => (
            <div
              key={r.num}
              className="grid grid-cols-[2.2rem_1fr_1fr] items-center py-1 px-1.5 rounded-lg hover:bg-white/[0.04]"
            >
              <span className="text-[#6C7689] text-right pr-2">{r.num}.</span>
              <span className="text-[#F2F4F9]">{r.w}</span>
              <span className="text-[#C8D1E2]">{r.b ?? ''}</span>
            </div>
          ))}
        </div>

        {error && (
          <div role="alert" className="px-4 py-2 text-xs text-[#FCA5A5] border-t border-white/[0.07]">
            {error}
          </div>
        )}

        <div className="p-3 border-t border-white/[0.08] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleOfferOrAcceptDraw()}
            disabled={Boolean(outcome) || isSyncing}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border text-xs font-medium disabled:opacity-45 transition-colors ${
              opponentOfferedDraw
                ? 'border-[#34D399]/55 bg-[#34D399]/14 text-[#A7F3D0]'
                : 'border-white/10 bg-white/[0.04] text-[#DCE3F0] hover:bg-white/[0.09]'
            }`}
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            {opponentOfferedDraw ? 'Remis annehmen' : 'Remis anbieten'}
          </button>
          <button
            type="button"
            onClick={() => void handleResign()}
            disabled={Boolean(outcome) || isSyncing}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-[#EF4444]/35 bg-[#2A1318]/80 text-xs font-medium text-[#FCA5A5] hover:bg-[#3A1920] disabled:opacity-45 transition-colors"
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            Aufgeben
          </button>
        </div>
      </aside>

      {outcome && (
        <GameResultOverlay
          outcome={outcome}
          whiteName={game.white_username}
          blackName={game.black_username}
          onAnalyze={handleAnalyze}
          onPlayAgain={() => {
            setOutcome(null);
            setGame(null);
          }}
          onBackHome={onBackHome}
        />
      )}
    </div>
  );
}

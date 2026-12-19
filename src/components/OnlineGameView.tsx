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
import { playChessSound } from '../utils/sound';
import { PlayableBoard } from './PlayableBoard';
import { GameResultOverlay } from './GameResultOverlay';

interface OnlineGameViewProps {
  profile: ProfileRow | null;
  initialGame?: GameRow | null;
  soundEnabled: boolean;
  onRequireAuth: () => void;
  onAnalyzePgn: (pgn: string) => void;
  onBackHome: () => void;
}

export function OnlineGameView({
  profile,
  initialGame = null,
  soundEnabled,
  onRequireAuth,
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

  const prevMovesLenRef = useRef(0);

  // Sync game state and sound on remote updates
  useEffect(() => {
    if (!game) return;
    const len = chess.history().length;
    if (len > prevMovesLenRef.current) {
      if (chess.inCheck()) playChessSound('check', soundEnabled);
      else playChessSound('move', soundEnabled);
    }
    prevMovesLenRef.current = len;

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
    onAnalyzePgn(pgn);
  };

  // Setup / Matchmaking Lobby
  if (!game) {
    return (
      <section
        aria-labelledby="online-lobby-heading"
        className="max-w-xl mx-auto rounded-[4px] border border-[#262B33] bg-[#181B20] p-6 space-y-5"
      >
        <div>
          <h1
            id="online-lobby-heading"
            className="font-display text-2xl font-bold text-[#F2F5F0]"
          >
            Online spielen
          </h1>
          <p className="text-sm text-[#8B94A3] mt-1">
            Sobald ein zweiter Spieler die gleiche Bedenkzeit sucht, startet eure Partie automatisch.
          </p>
        </div>

        {!isSupabaseConfigured ? (
          <div className="rounded-[4px] border border-[#2D333D] bg-[#14171C] p-4 space-y-2 text-sm text-[#B8C0CC]">
            <p className="font-medium text-[#F0F3F7]">
              Supabase ist noch nicht konfiguriert
            </p>
            <p className="text-xs text-[#8B94A3] leading-relaxed">
              Die Echtzeit-Warteschlange (<span className="font-mono">matchmaking_queue</span>), Partien (<span className="font-mono">games</span>) und das Matchmaking-RPC liegen vollständig vorbereitet in <span className="font-mono text-[#D6DCE5]">supabase/setup.sql</span>. Hinterlege <span className="font-mono text-[#D6DCE5]">VITE_SUPABASE_URL</span> und <span className="font-mono text-[#D6DCE5]">VITE_SUPABASE_ANON_KEY</span> in deiner <span className="font-mono">.env</span> (bzw. GitHub Actions Variable/Secret), um live zu spielen.
            </p>
          </div>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[#9AA4B2]">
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
                    className={`py-2 rounded-[4px] border font-mono text-xs font-semibold transition-colors disabled:opacity-60 ${
                      timeControlId === tc.id
                        ? 'border-[#5C9BE6] bg-[#1D2836] text-[#F2F5F0]'
                        : 'border-[#2D333D] bg-[#14171C] text-[#C6CDD8] hover:border-[#414B59]'
                    }`}
                  >
                    {tc.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {error && (
              <div role="alert" className="text-xs text-[#F0A4A2]">
                {error}
              </div>
            )}

            {!searching ? (
              <button
                type="button"
                disabled={isSyncing}
                onClick={() => void handleFindMatch()}
                className="w-full py-3 rounded-[4px] bg-[#5C9BE6] text-sm font-semibold text-[#0E1319] hover:bg-[#70AAF0] disabled:opacity-60 transition-colors"
              >
                {profile ? 'Gegner suchen' : 'Anmelden & Gegner suchen'}
              </button>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 py-3 rounded-[4px] border border-[#2D3E52] bg-[#161F2A] text-sm text-[#D8E7F7]">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Suche nach einem Gegner ({timeControlId})…
                </div>
                <button
                  type="button"
                  onClick={() => void handleCancelSearch()}
                  className="w-full py-2 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs font-medium text-[#C6CDD8] hover:bg-[#22272F]"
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
          <span className="text-sm font-semibold text-[#E8ECF1] truncate">
            {topName}
          </span>
          <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-[#E8ECF1]">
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
          <span className="text-sm font-semibold text-[#E8ECF1] truncate">
            {bottomName}
          </span>
          <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-[#E8ECF1]">
            {formatClockMs(bottomClock)}
          </span>
        </div>
      </div>

      <aside className="flex flex-col rounded-[4px] border border-[#262B33] bg-[#181B20] h-[440px] lg:h-[600px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262B33] flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#F0F3F7] truncate">
            {game.white_username} vs. {game.black_username}
          </div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Brett drehen"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs text-[#D6DCE5] hover:bg-[#22272F]"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            Drehen
          </button>
        </div>

        <div className="dark-scroll flex-1 overflow-y-auto px-3 py-2 font-mono text-xs space-y-0.5">
          {moveRows.map((r) => (
            <div
              key={r.num}
              className="grid grid-cols-[2.2rem_1fr_1fr] items-center py-1 px-1"
            >
              <span className="text-[#6E7785] text-right pr-2">{r.num}.</span>
              <span className="text-[#E8ECF1]">{r.w}</span>
              <span className="text-[#C6CDD8]">{r.b ?? ''}</span>
            </div>
          ))}
        </div>

        {error && (
          <div role="alert" className="px-4 py-2 text-xs text-[#F0A4A2] border-t border-[#22272F]">
            {error}
          </div>
        )}

        <div className="p-3 border-t border-[#262B33] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleOfferOrAcceptDraw()}
            disabled={Boolean(outcome) || isSyncing}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-[4px] border text-xs font-medium disabled:opacity-45 ${
              opponentOfferedDraw
                ? 'border-[#7FA650] bg-[#222B1F] text-[#D7E6D1]'
                : 'border-[#2D333D] bg-[#14171C] text-[#D6DCE5] hover:bg-[#22272F]'
            }`}
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            {opponentOfferedDraw ? 'Remis annehmen' : 'Remis anbieten'}
          </button>
          <button
            type="button"
            onClick={() => void handleResign()}
            disabled={Boolean(outcome) || isSyncing}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-[4px] border border-[#5A2B2A] bg-[#241616] text-xs font-medium text-[#F0A4A2] hover:bg-[#2E1B1B] disabled:opacity-45"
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

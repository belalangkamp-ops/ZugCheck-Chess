import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { BarChart3, RotateCw } from 'lucide-react';
import { supabase, type GameRow } from '../lib/supabase';
import { exportGamePgn, formatClockMs } from '../game/chessRules';
import { getChessMoveSoundType, playChessSound } from '../utils/sound';
import { PlayableBoard } from './PlayableBoard';

interface SpectatorViewProps {
  initialGame: GameRow;
  soundEnabled?: boolean;
  onAnalyzePgn: (pgn: string) => void;
}

/**
 * Real-time read-only spectator view subscribed to Supabase Realtime updates.
 */
export function SpectatorView({
  initialGame,
  soundEnabled = true,
  onAnalyzePgn,
}: SpectatorViewProps) {
  const [game, setGame] = useState<GameRow>(initialGame);
  const [flipped, setFlipped] = useState(false);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel(`spectate-${game.id}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'games',
          filter: `id=eq.${game.id}`,
        },
        (payload) => {
          setGame(payload.new as GameRow);
          setRealtimeError(null);
        }
      )
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('[Supabase:Spectate-Realtime]', status, err);
          setRealtimeError(
            `Echtzeit-Verbindung (${status}): ${err?.message ?? 'Live-Updates unterbrochen.'}`
          );
        }
      });

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [game.id]);

  const chess = useMemo(() => {
    const c = new Chess();
    if (game.pgn) {
      try {
        c.loadPgn(game.pgn, { strict: false });
      } catch {
        // ignore partial PGN
      }
    }
    return c;
  }, [game.pgn]);

  const hist = chess.history();
  const verbose = chess.history({ verbose: true });
  const lastMove = verbose[verbose.length - 1]
    ? { from: verbose[verbose.length - 1].from, to: verbose[verbose.length - 1].to }
    : null;

  const prevSpectateLenRef = useRef<number | null>(null);
  useEffect(() => {
    const len = verbose.length;
    if (prevSpectateLenRef.current === null) {
      prevSpectateLenRef.current = len;
      return;
    }
    if (len > prevSpectateLenRef.current) {
      const latest = verbose[len - 1];
      playChessSound(latest ? getChessMoveSoundType(latest) : 'move', soundEnabled);
    }
    prevSpectateLenRef.current = len;
  }, [verbose, soundEnabled]);

  const moveRows: Array<{ num: number; w: string; b?: string }> = [];
  for (let i = 0; i < hist.length; i += 2) {
    moveRows.push({ num: i / 2 + 1, w: hist[i], b: hist[i + 1] });
  }

  const topIsWhite = flipped;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      <div className="w-full max-w-[600px] mx-auto lg:mx-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#F2F4F9] truncate">
            {topIsWhite ? game.white_username : game.black_username}
          </span>
          <span className="studio-well font-mono text-sm font-semibold px-3 py-1 rounded-lg text-[#F2F4F9]">
            {formatClockMs(topIsWhite ? game.white_time_ms : game.black_time_ms)}
          </span>
        </div>

        <PlayableBoard
          fen={chess.fen()}
          flipped={flipped}
          movableColor={null}
          lastMove={lastMove}
          disabled
          onMove={() => undefined}
        />

        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#F2F4F9] truncate">
            {topIsWhite ? game.black_username : game.white_username}
          </span>
          <span className="studio-well font-mono text-sm font-semibold px-3 py-1 rounded-lg text-[#F2F4F9]">
            {formatClockMs(topIsWhite ? game.black_time_ms : game.white_time_ms)}
          </span>
        </div>
      </div>

      <aside className="studio-panel flex flex-col rounded-2xl h-[440px] lg:h-[600px] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-black/20">
          <div>
            <div className="text-sm font-semibold text-[#F6F8FC]">
              Zuschauer-Modus
            </div>
            <div className="text-xs text-[#9AA4B8]">
              {game.status === 'active'
                ? `Zug ${Math.ceil(hist.length / 2)}`
                : `Beendet (${game.result ?? '–'})`}
            </div>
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

        {realtimeError && (
          <div role="alert" className="px-4 py-2 text-xs text-[#FCA5A5] border-t border-white/[0.07] break-words">
            {realtimeError}
          </div>
        )}

        <div className="p-3 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() =>
              onAnalyzePgn(
                exportGamePgn(
                  chess,
                  game.white_username,
                  game.black_username,
                  null,
                  'Live-Partie'
                )
              )
            }
            className="rgb-btn-primary w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold"
          >
            <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            In Analyse öffnen
          </button>
        </div>
      </aside>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { BarChart3, RotateCw } from 'lucide-react';
import { supabase, type GameRow } from '../lib/supabase';
import { exportGamePgn, formatClockMs } from '../game/chessRules';
import { PlayableBoard } from './PlayableBoard';

interface SpectatorViewProps {
  initialGame: GameRow;
  onAnalyzePgn: (pgn: string) => void;
}

/**
 * Real-time read-only spectator view subscribed to Supabase Realtime updates.
 */
export function SpectatorView({ initialGame, onAnalyzePgn }: SpectatorViewProps) {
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

  const moveRows: Array<{ num: number; w: string; b?: string }> = [];
  for (let i = 0; i < hist.length; i += 2) {
    moveRows.push({ num: i / 2 + 1, w: hist[i], b: hist[i + 1] });
  }

  const topIsWhite = flipped;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      <div className="w-full max-w-[600px] mx-auto lg:mx-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#E8ECF1] truncate">
            {topIsWhite ? game.white_username : game.black_username}
          </span>
          <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-[#E8ECF1]">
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
          <span className="text-sm font-semibold text-[#E8ECF1] truncate">
            {topIsWhite ? game.black_username : game.white_username}
          </span>
          <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-[#E8ECF1]">
            {formatClockMs(topIsWhite ? game.black_time_ms : game.white_time_ms)}
          </span>
        </div>
      </div>

      <aside className="flex flex-col rounded-[4px] border border-[#262B33] bg-[#181B20] h-[440px] lg:h-[600px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262B33] flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-[#F0F3F7]">
              Zuschauer-Modus
            </div>
            <div className="text-xs text-[#8B94A3]">
              {game.status === 'active'
                ? `Zug ${Math.ceil(hist.length / 2)}`
                : `Beendet (${game.result ?? '–'})`}
            </div>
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

        {realtimeError && (
          <div role="alert" className="px-4 py-2 text-xs text-[#F0A4A2] border-t border-[#22272F] break-words">
            {realtimeError}
          </div>
        )}

        <div className="p-3 border-t border-[#262B33]">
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
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-[4px] bg-[#7FA650] text-xs font-semibold text-[#111510] hover:bg-[#8FB85C]"
          >
            <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
            In Analyse öffnen
          </button>
        </div>
      </aside>
    </div>
  );
}

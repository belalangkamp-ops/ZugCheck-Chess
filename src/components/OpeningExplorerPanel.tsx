import { BookOpen, Compass } from 'lucide-react';
import {
  formatExplorerGameCount,
  getOpeningExplorerData,
  type GameTheoryStatus,
  type OpeningExplorerMove,
} from '../analysis/openingExplorer';

interface OpeningExplorerPanelProps {
  fen: string;
  theoryStatus: GameTheoryStatus;
  onPlayExplorerMove: (move: OpeningExplorerMove) => void;
  onJumpToPly?: (ply: number) => void;
}

/**
 * Chess.com-style Opening Explorer with clickable theory continuations
 * and 3-segment White / Draw / Black Win-Draw-Loss percentage bars.
 */
export function OpeningExplorerPanel({
  fen,
  theoryStatus,
  onPlayExplorerMove,
  onJumpToPly,
}: OpeningExplorerPanelProps) {
  const data = getOpeningExplorerData(fen);

  return (
    <div
      className="dark-scroll flex-1 overflow-y-auto px-3 py-3 space-y-3"
      data-testid="opening-explorer-panel"
    >
      {/* Current opening & theory status card */}
      <div className="studio-well rounded-xl px-3 py-2.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-[#F4F6FC] truncate">
              {data.currentOpening
                ? `${data.currentOpening.eco} · ${data.currentOpening.name}`
                : theoryStatus.deepestOpeningLabel ?? 'Abseits der Theorie'}
            </span>
          </div>
          {data.inBook ? (
            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[10px] font-semibold text-emerald-200 shrink-0">
              Theorie
            </span>
          ) : (
            <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-medium text-[#98A3BA] shrink-0">
              Freie Stellung
            </span>
          )}
        </div>

        {theoryStatus.departurePly !== null && theoryStatus.departureMoveLabel && (
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#98A3BA]">
            <span>
              Theorie verlassen bei{' '}
              <strong className="font-mono text-[#E2E8F5]">
                {theoryStatus.departureMoveLabel}
              </strong>
            </span>
            {onJumpToPly && (
              <button
                type="button"
                onClick={() => onJumpToPly(Math.max(-1, theoryStatus.departurePly! - 1))}
                className="text-cyan-300 hover:text-cyan-200 underline underline-offset-2 shrink-0"
              >
                Zur Abzweigung
              </button>
            )}
          </div>
        )}
      </div>

      {/* Candidate theory moves table */}
      {data.moves.length > 0 ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-[minmax(0,1fr)_54px_124px] gap-2 px-2 text-[10px] font-medium uppercase tracking-wider text-[#7A859D]">
            <span>Zug</span>
            <span className="text-right">Partien</span>
            <span className="text-right">W / R / S</span>
          </div>

          <div className="space-y-1">
            {data.moves.map((m) => (
              <button
                key={m.uci}
                type="button"
                data-testid={`explorer-move-${m.san}`}
                onClick={() => onPlayExplorerMove(m)}
                className="w-full grid grid-cols-[minmax(0,1fr)_54px_124px] items-center gap-2 px-2 py-2 rounded-lg border border-white/[0.06] bg-white/[0.03] hover:bg-indigo-500/15 hover:border-indigo-400/40 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                title={`${m.san} (${m.eco} · ${m.name}) im Sandkasten testen`}
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-[#F4F6FC]">
                    {m.san}
                  </div>
                  <div className="text-[10px] text-[#8F99B0] truncate">{m.name}</div>
                </div>

                <span className="font-mono text-[11px] text-[#BAC4D8] text-right tabular-nums">
                  {formatExplorerGameCount(m.games)}
                </span>

                <div
                  className="h-4 rounded overflow-hidden flex text-[9px] font-mono font-bold border border-white/10"
                  aria-label={`Weiß ${m.whiteWinPct}%, Remis ${m.drawPct}%, Schwarz ${m.blackWinPct}%`}
                >
                  <div
                    className="flex items-center justify-center bg-[#ECEAE4] text-[#111522] overflow-hidden"
                    style={{ width: `${m.whiteWinPct}%` }}
                  >
                    {m.whiteWinPct >= 22 ? `${m.whiteWinPct}%` : ''}
                  </div>
                  <div
                    className="flex items-center justify-center bg-[#5E677A] text-[#F5F7FF] overflow-hidden"
                    style={{ width: `${m.drawPct}%` }}
                  >
                    {m.drawPct >= 22 ? `${m.drawPct}%` : ''}
                  </div>
                  <div
                    className="flex items-center justify-center bg-[#1D2230] text-[#E4E9F4] overflow-hidden"
                    style={{ width: `${m.blackWinPct}%` }}
                  >
                    {m.blackWinPct >= 22 ? `${m.blackWinPct}%` : ''}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center space-y-1.5">
          <Compass className="w-5 h-5 text-[#7A859D] mx-auto" aria-hidden="true" />
          <div className="text-xs font-medium text-[#D8E0F0]">
            Keine weiteren Theorie-Einträge ab dieser Stellung
          </div>
          <div className="text-[11px] text-[#808BA4]">
            Ziehe im Modus „Frei analysieren“ frei auf dem Brett oder folge den Stockfish-Varianten.
          </div>
        </div>
      )}
    </div>
  );
}

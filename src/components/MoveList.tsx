import { useEffect, useRef } from 'react';
import { CATEGORY_META, type AnalyzedMove, type ParsedMove } from '../types/chess';
import { formatScoreCompact } from '../analysis/expectedPoints';
import { formatMoveTimeSpent } from '../analysis/pgnParser';
import {
  isFilteredKeyMoveCategory,
  matchesReviewColor,
  type ReviewColorFilter,
} from '../analysis/reviewHighlights';

interface MoveListProps {
  moves: ParsedMove[];
  analyzedMoves: AnalyzedMove[];
  currentPly: number;
  colorFilter?: ReviewColorFilter;
  onSelectPly: (ply: number) => void;
}

/**
 * Clean 2-column algebraic move list with subtle RGB-studio highlight rings
 * for Brilliant / Great / Excellent own moves, compact evaluations, and move time spent.
 */
export function MoveList({
  moves,
  analyzedMoves,
  currentPly,
  colorFilter = 'all',
  onSelectPly,
}: MoveListProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentPly]);

  if (moves.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center text-sm text-[#808BA4]">
        Noch keine Züge geladen. Füge unten eine PGN-Partie ein oder wähle eine Beispielpartie.
      </div>
    );
  }

  // Group into pairs (White / Black) by moveNumber
  const rows: Array<{ moveNumber: number; white?: ParsedMove; black?: ParsedMove }> = [];
  for (const m of moves) {
    const last = rows[rows.length - 1];
    if (last && last.moveNumber === m.moveNumber && m.color === 'b') {
      last.black = m;
    } else {
      rows.push({
        moveNumber: m.moveNumber,
        white: m.color === 'w' ? m : undefined,
        black: m.color === 'b' ? m : undefined,
      });
    }
  }

  const analyzedByPly = new Map<number, AnalyzedMove>();
  for (const am of analyzedMoves) {
    analyzedByPly.set(am.ply, am);
  }

  const renderMoveCell = (move?: ParsedMove) => {
    if (!move) {
      return <div className="px-2 py-1.5" />;
    }
    const analyzed = analyzedByPly.get(move.ply);
    const showDetailsForColor =
      analyzed !== undefined && matchesReviewColor(move, colorFilter);
    const meta = showDetailsForColor ? CATEGORY_META[analyzed.category] : null;
    const isStrong =
      meta !== null && isFilteredKeyMoveCategory(analyzed?.category);
    const isActive = move.ply === currentPly;
    const dimmedOut =
      analyzed !== undefined && !matchesReviewColor(move, colorFilter);
    const timeLabel = formatMoveTimeSpent(move.timeSpentSeconds);
    const isSlowThink = (move.timeSpentSeconds ?? 0) >= 20;

    return (
      <button
        key={move.ply}
        ref={isActive ? activeRef : undefined}
        type="button"
        onClick={() => onSelectPly(move.ply)}
        aria-current={isActive ? 'true' : undefined}
        style={
          !isActive && isStrong && meta
            ? {
                backgroundColor: meta.bgTint,
                boxShadow: `inset 0 0 0 1px ${meta.color}66`,
              }
            : undefined
        }
        className={`group flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
          isActive
            ? 'bg-gradient-to-r from-indigo-500/30 via-violet-500/25 to-cyan-500/20 text-white ring-1 ring-indigo-400/55'
            : isStrong
            ? 'text-[#F6F8FF] hover:brightness-110'
            : dimmedOut
            ? 'text-[#6A7388] hover:bg-white/[0.04]'
            : 'text-[#DCE3F0] hover:bg-white/[0.05]'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[13px] font-medium whitespace-nowrap">
            {move.san}
          </span>
          {meta && (
            <span
              className="font-mono text-[11px] font-bold leading-none shrink-0"
              style={{ color: meta.color }}
              title={`${meta.label} (${meta.symbol})`}
            >
              {meta.symbol}
            </span>
          )}
        </span>
        <span className="flex items-center gap-1.5 shrink-0">
          {timeLabel && (
            <span
              className={`font-mono tabular-nums text-[10px] ${
                isSlowThink ? 'text-amber-300/90' : 'text-[#6D7890]'
              }`}
            >
              {timeLabel}
            </span>
          )}
          {showDetailsForColor && analyzed && (
            <span className="font-mono tabular-nums text-[11px] text-[#8F99B0] whitespace-nowrap">
              {formatScoreCompact(analyzed.evalAfter.score, analyzed.evalAfter.sideToMove)}
            </span>
          )}
        </span>
      </button>
    );
  };

  return (
    <div
      className="dark-scroll flex-1 overflow-y-auto px-2 py-2"
      role="list"
      aria-label="Zugliste"
    >
      <div className="flex flex-col gap-0.5">
        {rows.map((row) => (
          <div
            key={row.moveNumber}
            className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1"
            role="listitem"
          >
            <span className="font-mono text-[12px] text-[#727D96] text-right pr-1.5 select-none">
              {row.moveNumber}.
            </span>
            {renderMoveCell(row.white)}
            {renderMoveCell(row.black)}
          </div>
        ))}
      </div>
    </div>
  );
}

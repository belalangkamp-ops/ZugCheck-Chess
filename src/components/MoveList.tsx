import { useEffect, useRef } from 'react';
import { CATEGORY_META, type AnalyzedMove, type ParsedMove } from '../types/chess';
import { formatScoreCompact } from '../analysis/expectedPoints';

interface MoveListProps {
  moves: ParsedMove[];
  analyzedMoves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

/**
 * Clean 2-column algebraic move list with classification badges and compact evals.
 */
export function MoveList({
  moves,
  analyzedMoves,
  currentPly,
  onSelectPly,
}: MoveListProps) {
  const activeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentPly]);

  if (moves.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 text-center text-sm text-[#7E8794]">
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
    const meta = analyzed ? CATEGORY_META[analyzed.category] : null;
    const isActive = move.ply === currentPly;

    return (
      <button
        key={move.ply}
        ref={isActive ? activeRef : undefined}
        type="button"
        onClick={() => onSelectPly(move.ply)}
        aria-current={isActive ? 'true' : undefined}
        className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[4px] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650] ${
          isActive
            ? 'bg-[#2A3127] text-[#F2F5F0]'
            : 'text-[#D6DCE5] hover:bg-[#1F242B]'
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
        {analyzed && (
          <span className="font-mono text-[11px] text-[#8B94A3] whitespace-nowrap shrink-0">
            {formatScoreCompact(analyzed.evalAfter.score, analyzed.evalAfter.sideToMove)}
          </span>
        )}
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
            <span className="font-mono text-[12px] text-[#6E7785] text-right pr-1.5 select-none">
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

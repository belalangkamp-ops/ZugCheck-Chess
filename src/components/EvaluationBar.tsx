import type { Color, ScoreValue } from '../types/chess';
import { formatScoreCompact, scoreToEvalBarPercent } from '../analysis/expectedPoints';

interface EvaluationBarProps {
  score: ScoreValue;
  sideToMove: Color;
  flipped: boolean;
}

/**
 * Smooth vertical evaluation bar synced with the chessboard orientation.
 * Displays exact centipawns (e.g. +1,4) and forced mates (e.g. M3 / #).
 */
export function EvaluationBar({ score, sideToMove, flipped }: EvaluationBarProps) {
  const whitePct = scoreToEvalBarPercent(score, sideToMove);
  const label = formatScoreCompact(score, sideToMove);

  const isWhiteWinning =
    score.mate !== null
      ? score.mate > 0 || (score.mate === 0 && sideToMove === 'b')
      : (score.cp ?? 0) >= 0;

  // White portion anchors at the bottom when unflipped, top when flipped
  const whiteTopStyle = flipped
    ? { height: '100%', transform: `translateY(-${100 - whitePct}%)` }
    : { height: '100%', transform: `translateY(${100 - whitePct}%)` };

  const labelAtTop = flipped ? isWhiteWinning : !isWhiteWinning;

  return (
    <div
      className="relative w-7 sm:w-8 shrink-0 rounded-lg overflow-hidden border border-white/12 bg-[#141722] select-none shadow-[0_12px_30px_rgba(0,0,0,0.42)]"
      role="meter"
      aria-label={`Bewertung: ${label}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(whitePct)}
      data-testid="eval-bar"
    >
      {/* White advantage fill (compositor-only translateY) */}
      <div
        className="absolute inset-x-0 top-0 bg-gradient-to-b from-[#F5F7FC] to-[#DFE5F2] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={whiteTopStyle}
      />

      {/* Midline tick */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-[#8B5CF6]/55" />

      {/* Score label positioned inside the winning side */}
      <div
        className={`pointer-events-none absolute inset-x-0 flex justify-center font-mono text-[10px] font-semibold leading-none tracking-tight ${
          labelAtTop ? 'top-1.5' : 'bottom-1.5'
        } ${isWhiteWinning ? 'text-[#0E1017]' : 'text-[#F2F4F9]'}`}
      >
        {label}
      </div>
    </div>
  );
}

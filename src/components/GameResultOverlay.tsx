import { BarChart3, Home, RotateCcw, Trophy } from 'lucide-react';
import type { GameOutcome } from '../game/chessRules';

interface GameResultOverlayProps {
  outcome: GameOutcome;
  whiteName: string;
  blackName: string;
  onAnalyze: () => void;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

/**
 * Clean game-over overlay with winner, exact reason, and direct handoff to Stockfish Analysis.
 */
export function GameResultOverlay({
  outcome,
  whiteName,
  blackName,
  onAnalyze,
  onPlayAgain,
  onBackHome,
}: GameResultOverlayProps) {
  const headline =
    outcome.winner === 'draw'
      ? 'Remis'
      : outcome.winner === 'w'
      ? `${whiteName} gewinnt`
      : `${blackName} gewinnt`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-result-title"
      data-testid="game-result-overlay"
    >
      <div className="w-full max-w-sm rounded-[4px] border border-[#2F3640] bg-[#181B20] p-6 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex items-center justify-center w-11 h-11 rounded-[4px] border border-[#354032] bg-[#20271E] text-[#7FA650]">
            <Trophy className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2
            id="game-result-title"
            className="font-display text-xl font-bold text-[#F2F5F0]"
          >
            {headline}
          </h2>
          <div className="flex items-center gap-2 text-xs text-[#9AA4B2] font-mono">
            <span>{outcome.result}</span>
            <span aria-hidden="true" className="text-[#4B5461]">·</span>
            <span className="font-sans">{outcome.reason}</span>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={onAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[4px] bg-[#7FA650] text-sm font-semibold text-[#111510] hover:bg-[#8FB85C] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3C972]"
          >
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            Partie analysieren
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPlayAgain}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs font-medium text-[#E8ECF1] hover:bg-[#22272F] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Nochmal spielen
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs font-medium text-[#E8ECF1] hover:bg-[#22272F] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              Hauptseite
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

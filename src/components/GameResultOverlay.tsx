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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-result-title"
      data-testid="game-result-overlay"
    >
      <div className="rgb-card w-full max-w-sm rounded-2xl p-6 space-y-5">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="flex items-center justify-center w-12 h-12 rounded-xl border border-[#8B5CF6]/40 bg-gradient-to-br from-[#4285F4]/24 via-[#8B5CF6]/20 to-[#EC4899]/18 text-[#7DD3FC] shadow-[0_0_24px_rgba(99,102,241,0.22)]">
            <Trophy className="w-5 h-5" aria-hidden="true" />
          </div>
          <h2
            id="game-result-title"
            className="font-display text-xl font-bold text-[#F6F8FC]"
          >
            {headline}
          </h2>
          <div className="flex items-center gap-2 text-xs text-[#9AA4B8] font-mono">
            <span>{outcome.result}</span>
            <span aria-hidden="true" className="text-[#4F5B70]">·</span>
            <span className="font-sans">{outcome.reason}</span>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onAnalyze}
            className="rgb-btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            Partie analysieren
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onPlayAgain}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-medium text-[#F2F4F9] hover:bg-white/[0.09] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Nochmal spielen
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-medium text-[#F2F4F9] hover:bg-white/[0.09] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6366F1]"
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

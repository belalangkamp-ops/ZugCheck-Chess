import type { AnalyzedMove, GameAnalysisSummary, MoveCategory, SideSummary } from '../types/chess';
import { averageAccuracy } from './expectedPoints';

function emptyCounts(): Record<MoveCategory, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    forced: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function summarizeMoves(moves: AnalyzedMove[]): SideSummary {
  const counts = emptyCounts();
  const epLosses: number[] = [];

  for (const m of moves) {
    counts[m.category] += 1;
    // Exclude book & forced moves from accuracy penalty to match modern game reviews
    if (m.category !== 'book' && m.category !== 'forced') {
      epLosses.push(m.epLoss);
    }
  }

  const avgEpLoss =
    epLosses.length > 0
      ? epLosses.reduce((sum, v) => sum + v, 0) / epLosses.length
      : 0;

  return {
    accuracy: averageAccuracy(epLosses),
    counts,
    avgEpLoss,
  };
}

/**
 * Computes per-side accuracy and move classification counts.
 */
export function buildGameSummary(moves: AnalyzedMove[]): GameAnalysisSummary {
  const whiteMoves = moves.filter((m) => m.color === 'w');
  const blackMoves = moves.filter((m) => m.color === 'b');
  return {
    white: summarizeMoves(whiteMoves),
    black: summarizeMoves(blackMoves),
  };
}

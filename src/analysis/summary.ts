import type {
  AnalyzedMove,
  GameAnalysisSummary,
  GamePhaseId,
  MoveCategory,
  PhaseAccuracyStats,
  SideSummary,
} from '../types/chess';
import { averageAccuracy } from './expectedPoints';
import { detectMovePhase, estimateGamePerformanceElo } from './coachInsights';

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

function summarizeMoves(
  moves: AnalyzedMove[],
  playerEloHeader?: string
): SideSummary {
  const counts = emptyCounts();
  const epLosses: number[] = [];
  const phaseLosses: Record<GamePhaseId, number[]> = {
    opening: [],
    middlegame: [],
    endgame: [],
  };
  const phaseCounts: Record<GamePhaseId, number> = {
    opening: 0,
    middlegame: 0,
    endgame: 0,
  };

  for (const m of moves) {
    counts[m.category] += 1;
    const phase = detectMovePhase(m);
    phaseCounts[phase] += 1;

    // Exclude book & forced moves from accuracy penalty to match modern game reviews
    if (m.category !== 'book' && m.category !== 'forced') {
      epLosses.push(m.epLoss);
      phaseLosses[phase].push(m.epLoss);
    }
  }

  const avgEpLoss =
    epLosses.length > 0
      ? epLosses.reduce((sum, v) => sum + v, 0) / epLosses.length
      : 0;

  const accuracy = averageAccuracy(epLosses);

  const buildPhaseStats = (phase: GamePhaseId): PhaseAccuracyStats => ({
    moveCount: phaseCounts[phase],
    accuracy:
      phaseCounts[phase] === 0
        ? null
        : phaseLosses[phase].length > 0
        ? averageAccuracy(phaseLosses[phase])
        : 100,
  });

  const estimatedElo = estimateGamePerformanceElo({
    accuracy,
    evaluatedMoveCount: epLosses.length,
    blunders: counts.blunder,
    mistakes: counts.mistake + counts.miss,
    brilliantOrGreat: counts.brilliant + counts.great,
    playerEloHeader,
  });

  return {
    accuracy,
    estimatedElo,
    counts,
    avgEpLoss,
    phases: {
      opening: buildPhaseStats('opening'),
      middlegame: buildPhaseStats('middlegame'),
      endgame: buildPhaseStats('endgame'),
    },
  };
}

/**
 * Computes per-side accuracy, estimated Game Rating (Elo), phase accuracies,
 * and move classification counts.
 */
export function buildGameSummary(
  moves: AnalyzedMove[],
  headers?: { WhiteElo?: string; BlackElo?: string }
): GameAnalysisSummary {
  const whiteMoves = moves.filter((m) => m.color === 'w');
  const blackMoves = moves.filter((m) => m.color === 'b');
  return {
    white: summarizeMoves(whiteMoves, headers?.WhiteElo),
    black: summarizeMoves(blackMoves, headers?.BlackElo),
  };
}

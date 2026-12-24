import type { Color, ScoreValue } from '../types/chess';

/**
 * Standard Lichess / Chess.com inspired sigmoid slope constant for Expected Points.
 * Maps centipawn advantage (White perspective) to winning expectation [0.00, 1.00].
 */
export const EP_SIGMOID_K = 0.00368208;

/**
 * Converts a White-perspective engine score (centipawns or forced mate)
 * into Expected Points for White in [0.00, 1.00].
 */
export function scoreToWhiteExpectedPoints(
  score: ScoreValue,
  sideToMove: Color = 'w'
): number {
  if (score.mate !== null) {
    if (score.mate === 0) {
      // Side to move is checkmated
      return sideToMove === 'w' ? 0 : 1;
    }
    return score.mate > 0 ? 1 : 0;
  }
  const cp = score.cp ?? 0;
  const clamped = Math.max(-10000, Math.min(10000, cp));
  return 1 / (1 + Math.exp(-EP_SIGMOID_K * clamped));
}

/**
 * Convert White's Expected Points [0, 1] into the given player's Expected Points.
 */
export function expectedPointsForColor(whiteEp: number, color: Color): number {
  return color === 'w' ? whiteEp : 1 - whiteEp;
}

/**
 * Calculate lost Expected Points for a move, clamped strictly to [0, 1].
 */
export function calculateEpLoss(
  whiteEpBefore: number,
  whiteEpAfter: number,
  moverColor: Color
): number {
  const before = expectedPointsForColor(whiteEpBefore, moverColor);
  const after = expectedPointsForColor(whiteEpAfter, moverColor);
  return Math.max(0, Math.min(1, before - after));
}

/**
 * Compute White-perspective bar fill percentage [0, 100] for the Evaluation Bar.
 * Uses Expected Points directly so visual movement feels natural and accurate.
 */
export function scoreToEvalBarPercent(
  score: ScoreValue,
  sideToMove: Color = 'w'
): number {
  if (score.mate !== null) {
    if (score.mate === 0) {
      return sideToMove === 'w' ? 0 : 100;
    }
    return score.mate > 0 ? 100 : 0;
  }
  const ep = scoreToWhiteExpectedPoints(score, sideToMove);
  // Keep a tiny visible edge for extreme non-mate scores so bar clearly shows non-mate
  return Math.max(3, Math.min(97, ep * 100));
}

/**
 * Format an engine score cleanly (German decimal comma for pawns, #N / M N for forced mates).
 */
export function formatScore(score: ScoreValue, sideToMove: Color = 'w'): string {
  if (score.mate !== null) {
    if (score.mate === 0) {
      return sideToMove === 'w' ? '0-1' : '1-0';
    }
    return score.mate > 0 ? `#${score.mate}` : `-#${Math.abs(score.mate)}`;
  }
  const cp = score.cp ?? 0;
  const pawns = cp / 100;
  const formatted = Math.abs(pawns).toFixed(2).replace('.', ',');
  if (Math.abs(pawns) < 0.005) {
    return '0,00';
  }
  return pawns > 0 ? `+${formatted}` : `-${formatted}`;
}

/**
 * Short evaluation label suitable for tight spaces (eval bar, move rows).
 */
export function formatScoreCompact(score: ScoreValue, sideToMove: Color = 'w'): string {
  if (score.mate !== null) {
    if (score.mate === 0) {
      return '#';
    }
    return `M${Math.abs(score.mate)}`;
  }
  const pawns = (score.cp ?? 0) / 100;
  if (Math.abs(pawns) < 0.05) return '0,0';
  const abs = Math.abs(pawns);
  const str = abs >= 10 ? abs.toFixed(0) : abs.toFixed(1).replace('.', ',');
  return pawns > 0 ? `+${str}` : `-${str}`;
}

/**
 * Format the evaluation difference from the mover's perspective.
 */
export function formatScoreDelta(
  before: ScoreValue,
  after: ScoreValue,
  moverColor: Color,
  epLoss: number
): string {
  if (before.mate !== null || after.mate !== null) {
    const pct = (epLoss * 100).toFixed(1).replace('.', ',');
    if (epLoss < 0.002) return '0,0 % EP';
    return `-${pct} % EP`;
  }
  const flip = moverColor === 'w' ? 1 : -1;
  const diffPawns = (((after.cp ?? 0) - (before.cp ?? 0)) * flip) / 100;
  const sign = diffPawns > 0.004 ? '+' : diffPawns < -0.004 ? '-' : '';
  const unit = Math.abs(Math.abs(diffPawns) - 1) < 0.005 ? 'Bauer' : 'Bauern';
  return `${sign}${Math.abs(diffPawns).toFixed(2).replace('.', ',')} ${unit}`;
}

/**
 * Format Expected Points loss percentage.
 */
export function formatEpLossPercent(epLoss: number): string {
  if (epLoss < 0.001) return '0,0 %';
  return `-${(epLoss * 100).toFixed(1).replace('.', ',')} %`;
}

/**
 * Convert a single move's EP loss into a CAPS-style accuracy score [0, 100].
 */
export function moveAccuracyFromEpLoss(epLoss: number): number {
  const winPctLoss = epLoss * 100;
  const acc = 103.1668 * Math.exp(-0.04354 * winPctLoss) - 3.1669;
  return Math.max(0, Math.min(100, acc));
}

/**
 * Average move accuracy for a side.
 */
export function averageAccuracy(epLosses: number[]): number {
  if (epLosses.length === 0) return 100;
  const sum = epLosses.reduce((acc, loss) => acc + moveAccuracyFromEpLoss(loss), 0);
  return Math.round((sum / epLosses.length) * 10) / 10;
}

export interface WdlPercentages {
  whiteWinPct: number;
  drawPct: number;
  blackWinPct: number;
}

/**
 * Estimates Stockfish/Chess.com-style Win / Draw / Loss percentages from a score.
 * Guarantees whiteWinPct + drawPct + blackWinPct === 100.
 */
export function expectedWdlPercentages(
  score: ScoreValue,
  sideToMove: Color = 'w'
): WdlPercentages {
  if (score.mate !== null) {
    if (score.mate === 0) {
      return sideToMove === 'w'
        ? { whiteWinPct: 0, drawPct: 0, blackWinPct: 100 }
        : { whiteWinPct: 100, drawPct: 0, blackWinPct: 0 };
    }
    return score.mate > 0
      ? { whiteWinPct: 100, drawPct: 0, blackWinPct: 0 }
      : { whiteWinPct: 0, drawPct: 0, blackWinPct: 100 };
  }

  const ep = scoreToWhiteExpectedPoints(score, sideToMove);
  const closenessToEqual = Math.max(0, 1 - Math.abs(ep - 0.5) * 2);
  // Equal positions have ~42% draw chance; lopsided positions approach 0%
  const rawDraw = Math.round(42 * Math.pow(closenessToEqual, 1.35));
  const drawPct = Math.max(0, Math.min(48, rawDraw));
  const nonDraw = 100 - drawPct;

  // Solve: ep = whiteWin + 0.5 * draw => whiteWin = ep*100 - 0.5*draw
  const rawWhite = Math.round(ep * 100 - 0.5 * drawPct);
  const whiteWinPct = Math.max(0, Math.min(nonDraw, rawWhite));
  const blackWinPct = Math.max(0, nonDraw - whiteWinPct);

  return {
    whiteWinPct,
    drawPct,
    blackWinPct,
  };
}


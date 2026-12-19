import { Chess, type PieceSymbol, type Square } from 'chess.js';
import type { Color, MoveCategory, PositionEvaluation, ParsedMove } from '../types/chess';
import { calculateEpLoss, expectedPointsForColor } from './expectedPoints';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Detects whether a move sacrifices material or leaves a non-pawn piece
 * undefended / attacked by a less-valuable piece (en prise).
 */
export function isMaterialSacrificeOrHanging(
  fenBefore: string,
  fenAfter: string,
  moveUci: string,
  moverColor: Color,
  capturedPiece?: string
): boolean {
  const after = new Chess(fenAfter);
  const opponent: Color = moverColor === 'w' ? 'b' : 'w';
  const toSquare = moveUci.slice(2, 4) as Square;
  const movedPiece = after.get(toSquare);

  if (!movedPiece || movedPiece.color !== moverColor) {
    return false;
  }

  // Case 1: Exchange sacrifice or piece sacrifice directly on the destination square
  const movedValue = PIECE_VALUES[movedPiece.type];
  const capturedValue = capturedPiece ? PIECE_VALUES[capturedPiece as PieceSymbol] ?? 0 : 0;

  if (movedValue >= 3 && movedValue > capturedValue) {
    const attackers = after.attackers(toSquare, opponent);
    if (attackers.length > 0) {
      const defenders = after.attackers(toSquare, moverColor);
      // Undefended piece left en prise
      if (defenders.length === 0) {
        return true;
      }
      // Attacked by a strictly cheaper piece (e.g. pawn/knight attacks queen/rook)
      const lowestAttackerValue = Math.min(
        ...attackers.map((sq) => {
          const p = after.get(sq);
          return p ? PIECE_VALUES[p.type] : 99;
        })
      );
      if (lowestAttackerValue < movedValue) {
        return true;
      }
    }
  }

  // Case 2: Another valuable friendly piece (>=3) was left hanging / attacked by cheaper piece
  const before = new Chess(fenBefore);
  const boardAfter = after.board();
  for (const row of boardAfter) {
    for (const cell of row) {
      if (!cell || cell.color !== moverColor || cell.square === toSquare) continue;
      const val = PIECE_VALUES[cell.type];
      if (val < 3) continue;

      const oppAfter = after.attackers(cell.square, opponent);
      if (oppAfter.length === 0) continue;

      const defAfter = after.attackers(cell.square, moverColor);
      const lowestAfter = Math.min(
        ...oppAfter.map((sq) => {
          const p = after.get(sq);
          return p ? PIECE_VALUES[p.type] : 99;
        })
      );

      const wasHangingAfter = defAfter.length === 0 || lowestAfter < val;
      if (!wasHangingAfter) continue;

      // Only count as a sacrifice if it was NOT already hanging before this move
      const oppBefore = before.attackers(cell.square, opponent);
      const defBefore = before.attackers(cell.square, moverColor);
      const lowestBefore =
        oppBefore.length > 0
          ? Math.min(
              ...oppBefore.map((sq) => {
                const p = before.get(sq);
                return p ? PIECE_VALUES[p.type] : 99;
              })
            )
          : 99;
      const wasHangingBefore = oppBefore.length > 0 && (defBefore.length === 0 || lowestBefore < val);

      if (!wasHangingBefore) {
        return true;
      }
    }
  }

  return false;
}

export interface ClassificationInput {
  move: ParsedMove;
  evalBefore: PositionEvaluation;
  evalAfter: PositionEvaluation;
  inOpeningBook: boolean;
  /** EP loss of the opponent's immediately preceding move (if any) */
  previousMoveEpLoss?: number;
  /** Whether the opponent's immediately preceding move was a mistake/blunder/inaccuracy */
  previousMoveWasError?: boolean;
  /** Override sacrifice detection (useful for deterministic unit tests) */
  isSacrificeOverride?: boolean;
}

export interface ClassificationResult {
  category: MoveCategory;
  epLoss: number;
  whiteEpBefore: number;
  whiteEpAfter: number;
}

/**
 * Classifies a move using the Expected Points model and the user's exact rules:
 * - Forced: Only 1 legal move
 * - Book: Matches built-in opening book
 * - Brilliant (!!): Material sacrifice / undefended piece, still Best/Good (epLoss <= 0.05),
 *   and position was not already completely won before (moverEpBefore < 0.85)
 * - Great (!): Clear gap to 2nd best move in MultiPV (>= 0.14 EP) and near-best (epLoss <= 0.02)
 * - Miss (X): Opponent made an error on the previous move and player failed to punish (epLoss >= 0.10)
 * - Best: 0.00 loss (or matches engine's top move)
 * - Excellent: 0.00 – 0.02 loss
 * - Good: 0.02 – 0.05 loss
 * - Inaccuracy (?!): 0.05 – 0.10 loss
 * - Mistake (?): 0.10 – 0.20 loss
 * - Blunder (??): 0.20 – 1.00 loss
 */
export function classifyMove(input: ClassificationInput): ClassificationResult {
  const {
    move,
    evalBefore,
    evalAfter,
    inOpeningBook,
    previousMoveEpLoss = 0,
    previousMoveWasError = false,
    isSacrificeOverride,
  } = input;

  const whiteEpBefore = evalBefore.whiteEp;
  const whiteEpAfter = evalAfter.whiteEp;
  const epLoss = calculateEpLoss(whiteEpBefore, whiteEpAfter, move.color);
  const moverEpBefore = expectedPointsForColor(whiteEpBefore, move.color);
  const moverEpAfter = expectedPointsForColor(whiteEpAfter, move.color);
  const isEngineBestMove =
    evalBefore.bestMoveUci !== null && evalBefore.bestMoveUci === move.uci;

  // 1. Forced move
  if (move.legalMovesCount === 1) {
    return { category: 'forced', epLoss, whiteEpBefore, whiteEpAfter };
  }

  const isCheckmate = new Chess(move.fenAfter).isCheckmate();

  // 2. Opening book (never downgrade checkmates to mere book moves)
  if (inOpeningBook && !isCheckmate) {
    return { category: 'book', epLoss, whiteEpBefore, whiteEpAfter };
  }

  // 3. Brilliant (!!): sacrifice + still Best/Good + not already completely won
  const isGoodOrBetter = epLoss <= 0.05 || isEngineBestMove;
  if (isGoodOrBetter && moverEpBefore < 0.85 && moverEpAfter >= 0.45) {
    const isSacrifice =
      isSacrificeOverride !== undefined
        ? isSacrificeOverride
        : isMaterialSacrificeOrHanging(
            move.fenBefore,
            move.fenAfter,
            move.uci,
            move.color,
            move.captured
          );
    if (isSacrifice && (isEngineBestMove || epLoss <= 0.025)) {
      return { category: 'brilliant', epLoss, whiteEpBefore, whiteEpAfter };
    }
  }

  // 3.5. Checkmate finishes deserve Great highlight
  if (isCheckmate) {
    return { category: 'great', epLoss, whiteEpBefore, whiteEpAfter };
  }

  // 4. Great (!): game-deciding / only good move (clear gap to second-best in MultiPV)
  const topLine = evalBefore.lines[0];
  const secondLine = evalBefore.lines[1];
  if (topLine && secondLine && (isEngineBestMove || epLoss <= 0.02)) {
    const ep1 = expectedPointsForColor(topLine.whiteEp, move.color);
    const ep2 = expectedPointsForColor(secondLine.whiteEp, move.color);
    const gap = ep1 - ep2;
    const meaningfulPosition = moverEpBefore >= 0.2 && moverEpBefore <= 0.92;
    if (gap >= 0.14 && meaningfulPosition) {
      return { category: 'great', epLoss, whiteEpBefore, whiteEpAfter };
    }
  }

  // 5. Miss (X): Opponent blundered/mistook on previous move, player missed punishment
  const opponentMadeError =
    previousMoveWasError || previousMoveEpLoss >= 0.10;
  if (opponentMadeError && epLoss >= 0.10) {
    return { category: 'miss', epLoss, whiteEpBefore, whiteEpAfter };
  }

  // 6. Standard Expected Points thresholds
  if (isEngineBestMove || epLoss <= 0.002) {
    return { category: 'best', epLoss, whiteEpBefore, whiteEpAfter };
  }
  if (epLoss <= 0.02) {
    return { category: 'excellent', epLoss, whiteEpBefore, whiteEpAfter };
  }
  if (epLoss <= 0.05) {
    return { category: 'good', epLoss, whiteEpBefore, whiteEpAfter };
  }
  if (epLoss <= 0.10) {
    return { category: 'inaccuracy', epLoss, whiteEpBefore, whiteEpAfter };
  }
  if (epLoss <= 0.20) {
    return { category: 'mistake', epLoss, whiteEpBefore, whiteEpAfter };
  }
  return { category: 'blunder', epLoss, whiteEpBefore, whiteEpAfter };
}

import { Chess, type Color, type PieceSymbol } from 'chess.js';

export type CapturedPieceType = Exclude<PieceSymbol, 'k'>;

export interface MaterialCaptureState {
  /** Black pieces captured by White, ordered Q, R, B, N, P */
  capturedByWhite: CapturedPieceType[];
  /** White pieces captured by Black, ordered Q, R, B, N, P */
  capturedByBlack: CapturedPieceType[];
  /** Material points remaining on the board (without kings) */
  whitePoints: number;
  blackPoints: number;
  /** Net material advantage, null if equal */
  advantage: {
    color: Color | null;
    points: number;
  };
}

const PIECE_ORDER: CapturedPieceType[] = ['q', 'r', 'b', 'n', 'p'];

const INITIAL_COUNTS: Record<CapturedPieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const PIECE_VALUES: Record<CapturedPieceType, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

/**
 * Computes captured pieces and net material advantage (+N) from a FEN string
 * using standard Chess.com piece weights (Q=9, R=5, B=3, N=3, P=1).
 */
export function getMaterialCaptureState(fen: string): MaterialCaptureState {
  const remaining: Record<Color, Record<CapturedPieceType, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  try {
    const chess = new Chess(fen);
    for (const row of chess.board()) {
      for (const cell of row) {
        if (!cell || cell.type === 'k') continue;
        remaining[cell.color][cell.type] += 1;
      }
    }
  } catch {
    return {
      capturedByWhite: [],
      capturedByBlack: [],
      whitePoints: 39,
      blackPoints: 39,
      advantage: { color: null, points: 0 },
    };
  }

  let whitePoints = 0;
  let blackPoints = 0;
  const capturedByWhite: CapturedPieceType[] = [];
  const capturedByBlack: CapturedPieceType[] = [];

  for (const type of PIECE_ORDER) {
    whitePoints += remaining.w[type] * PIECE_VALUES[type];
    blackPoints += remaining.b[type] * PIECE_VALUES[type];

    const missingBlack = Math.max(0, INITIAL_COUNTS[type] - remaining.b[type]);
    for (let i = 0; i < missingBlack; i++) {
      capturedByWhite.push(type);
    }

    const missingWhite = Math.max(0, INITIAL_COUNTS[type] - remaining.w[type]);
    for (let i = 0; i < missingWhite; i++) {
      capturedByBlack.push(type);
    }
  }

  const diff = whitePoints - blackPoints;
  return {
    capturedByWhite,
    capturedByBlack,
    whitePoints,
    blackPoints,
    advantage: {
      color: diff > 0 ? 'w' : diff < 0 ? 'b' : null,
      points: Math.abs(diff),
    },
  };
}

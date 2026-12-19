import { Chess, type Color, type PieceSymbol } from 'chess.js';

export interface BoardPieceRef {
  type: PieceSymbol;
  color: Color;
}

export interface PieceSlide {
  id: string;
  piece: BoardPieceRef;
  from: string;
  to: string;
  capturedPiece?: BoardPieceRef | null;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function squareToBoardGridCoords(
  square: string,
  flipped: boolean
): { col: number; row: number } | null {
  if (!square || square.length < 2) return null;
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  if (fileIdx === -1 || rankIdx === -1) return null;
  return {
    col: flipped ? 7 - fileIdx : fileIdx,
    row: flipped ? 7 - rankIdx : rankIdx,
  };
}

type BoardGrid = ReturnType<Chess['board']>;

function getGridPiece(grid: BoardGrid, square: string): BoardPieceRef | null {
  if (!square || square.length < 2) return null;
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  if (fileIdx === -1 || rankIdx === -1) return null;
  const cell = grid[rankIdx]?.[fileIdx];
  return cell ? { type: cell.type, color: cell.color } : null;
}

function countChangedSquares(prevGrid: BoardGrid, nextGrid: BoardGrid): number {
  let changed = 0;
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const a = prevGrid[r]?.[f];
      const b = nextGrid[r]?.[f];
      if ((a?.type ?? null) !== (b?.type ?? null) || (a?.color ?? null) !== (b?.color ?? null)) {
        changed++;
      }
    }
  }
  return changed;
}

function samePiece(a: BoardPieceRef | null, b: BoardPieceRef | null): boolean {
  if (!a || !b) return a === b;
  return a.type === b.type && a.color === b.color;
}

/**
 * Computes smooth sliding transitions between `prevFen` and `nextFen`.
 * Supports forward single moves (including captures, promotions, en passant, castling),
 * backward 1-ply steps in analysis, and cleanly skips multi-move jumps.
 */
export function computePieceSlideTransitions(
  prevFen: string | null | undefined,
  nextFen: string | null | undefined,
  lastMove?: { from: string; to: string } | null
): PieceSlide[] {
  if (!prevFen || !nextFen || prevFen === nextFen) return [];

  let prevGrid: BoardGrid;
  let nextGrid: BoardGrid;
  try {
    prevGrid = new Chess(prevFen).board();
    nextGrid = new Chess(nextFen).board();
  } catch {
    return [];
  }

  const changedCount = countChangedSquares(prevGrid, nextGrid);
  if (changedCount === 0 || changedCount > 4) {
    return [];
  }

  // 1. Direct forward move matching `lastMove`
  if (lastMove && lastMove.from !== lastMove.to) {
    const prevFrom = getGridPiece(prevGrid, lastMove.from);
    const nextFrom = getGridPiece(nextGrid, lastMove.from);
    const nextTo = getGridPiece(nextGrid, lastMove.to);
    const prevTo = getGridPiece(prevGrid, lastMove.to);

    if (
      prevFrom &&
      !nextFrom &&
      nextTo &&
      prevFrom.color === nextTo.color &&
      (prevFrom.type === nextTo.type || prevFrom.type === 'p')
    ) {
      const slides: PieceSlide[] = [
        {
          id: `${lastMove.from}-${lastMove.to}`,
          piece: nextTo,
          from: lastMove.from,
          to: lastMove.to,
          capturedPiece: prevTo,
        },
      ];

      // Check for castling rook slide
      if (nextTo.type === 'k') {
        const fromFile = FILES.indexOf(lastMove.from[0] as (typeof FILES)[number]);
        const toFile = FILES.indexOf(lastMove.to[0] as (typeof FILES)[number]);
        const rank = lastMove.from[1];
        if (fromFile !== -1 && toFile !== -1 && Math.abs(toFile - fromFile) === 2) {
          const rookFrom = `${toFile > fromFile ? 'h' : 'a'}${rank}`;
          const rookTo = `${toFile > fromFile ? 'f' : 'd'}${rank}`;
          const prevRook = getGridPiece(prevGrid, rookFrom);
          const nextRook = getGridPiece(nextGrid, rookTo);
          if (
            prevRook?.type === 'r' &&
            prevRook.color === nextTo.color &&
            nextRook?.type === 'r' &&
            nextRook.color === nextTo.color
          ) {
            slides.push({
              id: `${rookFrom}-${rookTo}`,
              piece: nextRook,
              from: rookFrom,
              to: rookTo,
            });
          }
        }
      }

      return slides;
    }
  }

  // 2. Diff fallback for stepping backward 1 ply in analysis (or un-tagged single-ply updates)
  const losses: Array<{ square: string; piece: BoardPieceRef }> = [];
  const gains: Array<{ square: string; piece: BoardPieceRef; replaced: BoardPieceRef | null }> = [];

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const sq = `${FILES[f]}${RANKS[r]}`;
      const a = prevGrid[r]?.[f] ?? null;
      const b = nextGrid[r]?.[f] ?? null;
      const prevRef = a ? { type: a.type, color: a.color } : null;
      const nextRef = b ? { type: b.type, color: b.color } : null;
      if (samePiece(prevRef, nextRef)) continue;
      if (prevRef) losses.push({ square: sq, piece: prevRef });
      if (nextRef) gains.push({ square: sq, piece: nextRef, replaced: prevRef });
    }
  }

  const usedLossIdx = new Set<number>();
  const slides: PieceSlide[] = [];

  for (const gain of gains) {
    const matchIdx = losses.findIndex(
      (loss, idx) =>
        !usedLossIdx.has(idx) &&
        loss.piece.color === gain.piece.color &&
        loss.piece.type === gain.piece.type
    );
    if (matchIdx !== -1) {
      usedLossIdx.add(matchIdx);
      const loss = losses[matchIdx];
      slides.push({
        id: `${loss.square}-${gain.square}`,
        piece: gain.piece,
        from: loss.square,
        to: gain.square,
        capturedPiece: gain.replaced,
      });
    }
  }

  // Handle stepping backward across a promotion (e.g. Q on e8 -> P on e7)
  if (slides.length === 0 && gains.length === 1 && losses.length === 1) {
    const gain = gains[0];
    const loss = losses[0];
    if (
      gain.piece.color === loss.piece.color &&
      gain.piece.type === 'p' &&
      (loss.square[1] === '8' || loss.square[1] === '1') &&
      (gain.square[1] === '7' || gain.square[1] === '2')
    ) {
      slides.push({
        id: `${loss.square}-${gain.square}`,
        piece: gain.piece,
        from: loss.square,
        to: gain.square,
        capturedPiece: gain.replaced,
      });
    }
  }

  if (slides.length === 0 || slides.length > 2) return [];

  // All sliding pieces in a single half-move must belong to the same color
  const moverColor = slides[0].piece.color;
  if (slides.some((s) => s.piece.color !== moverColor)) {
    return [];
  }

  return slides;
}

import { useMemo } from 'react';
import { Chess, type Square } from 'chess.js';
import { CATEGORY_META, type MoveCategory } from '../types/chess';
import { ChessPiece } from './ChessPieces';

interface ChessBoardProps {
  fen: string;
  flipped: boolean;
  lastMove?: { from: string; to: string } | null;
  bestMoveUci?: string | null;
  showBestMoveArrow?: boolean;
  moveCategory?: MoveCategory | null;
  moveBadgeSquare?: string | null;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToBoardCenter(square: string, flipped: boolean): { x: number; y: number } | null {
  if (!square || square.length < 2) return null;
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  if (fileIdx === -1 || rankIdx === -1) return null;

  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col + 0.5, y: row + 0.5 };
}

function getBadgePosition(square: string, flipped: boolean): { col: number; row: number } | null {
  if (!square || square.length < 2) return null;
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  if (fileIdx === -1 || rankIdx === -1) return null;
  return {
    col: flipped ? 7 - fileIdx : fileIdx,
    row: flipped ? 7 - rankIdx : rankIdx,
  };
}

/**
 * Interactive responsive chessboard rendered with SVG pieces, best-move arrow,
 * last-move highlight, king-in-check highlight, and destination-square classification badge.
 */
export function ChessBoard({
  fen,
  flipped,
  lastMove = null,
  bestMoveUci = null,
  showBestMoveArrow = true,
  moveCategory = null,
  moveBadgeSquare = null,
}: ChessBoardProps) {
  const { board, checkedKingSquare } = useMemo(() => {
    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      chess = new Chess();
    }
    const grid = chess.board();
    let kingSq: Square | null = null;
    if (chess.inCheck()) {
      const turn = chess.turn();
      for (const row of grid) {
        for (const sq of row) {
          if (sq && sq.type === 'k' && sq.color === turn) {
            kingSq = sq.square;
            break;
          }
        }
      }
    }
    return { board: grid, checkedKingSquare: kingSq };
  }, [fen]);

  const orderedRanks = flipped ? [...RANKS].reverse() : RANKS;
  const orderedFiles = flipped ? [...FILES].reverse() : FILES;

  const arrow = useMemo(() => {
    if (!showBestMoveArrow || !bestMoveUci || bestMoveUci.length < 4) return null;
    const from = squareToBoardCenter(bestMoveUci.slice(0, 2), flipped);
    const to = squareToBoardCenter(bestMoveUci.slice(2, 4), flipped);
    if (!from || !to) return null;
    if (from.x === to.x && from.y === to.y) return null;
    return { from, to };
  }, [showBestMoveArrow, bestMoveUci, flipped]);

  const badgePos =
    moveCategory && moveBadgeSquare ? getBadgePosition(moveBadgeSquare, flipped) : null;
  const badgeMeta = moveCategory ? CATEGORY_META[moveCategory] : null;

  return (
    <div
      className="relative aspect-square w-full select-none rounded-[4px] overflow-hidden border border-[#2D333D] shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
      data-testid="chess-board"
      data-fen={fen}
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {orderedRanks.map((rank, rIdx) =>
          orderedFiles.map((file, fIdx) => {
            const squareName = `${file}${rank}` as Square;
            const fileIndexGlobal = FILES.indexOf(file);
            const rankIndexGlobal = RANKS.indexOf(rank);
            const isLight = (fileIndexGlobal + rankIndexGlobal) % 2 === 0;
            const cell = board[rankIndexGlobal]?.[fileIndexGlobal];

            const isLastFrom = lastMove?.from === squareName;
            const isLastTo = lastMove?.to === squareName;
            const isChecked = checkedKingSquare === squareName;

            const baseBg = isLight ? 'bg-[#E3DFD3]' : 'bg-[#637F58]';
            const lastHighlight = isLastFrom || isLastTo
              ? isLight
                ? 'bg-[#D6CF7D]'
                : 'bg-[#94A446]'
              : baseBg;

            const coordColor = isLight ? 'text-[#556B4B]' : 'text-[#E3DFD3]/90';

            return (
              <div
                key={squareName}
                className={`relative flex items-center justify-center ${lastHighlight}`}
                data-square={squareName}
              >
                {/* Check radial indicator */}
                {isChecked && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(220,38,38,0.85) 0%, rgba(220,38,38,0.35) 55%, transparent 78%)',
                    }}
                  />
                )}

                {/* Rank coordinate on left column */}
                {fIdx === 0 && (
                  <span
                    className={`pointer-events-none absolute top-[2px] left-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none ${coordColor}`}
                  >
                    {rank}
                  </span>
                )}

                {/* File coordinate on bottom row */}
                {rIdx === 7 && (
                  <span
                    className={`pointer-events-none absolute bottom-[2px] right-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none ${coordColor}`}
                  >
                    {file}
                  </span>
                )}

                {/* Piece */}
                {cell && (
                  <div className="relative z-10 w-[86%] h-[86%]">
                    <ChessPiece type={cell.type} color={cell.color} />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Best-move arrow overlay */}
      {arrow && (
        <svg
          viewBox="0 0 8 8"
          className="pointer-events-none absolute inset-0 z-20 w-full h-full"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="best-move-arrowhead"
              markerWidth="3"
              markerHeight="3"
              refX="1.9"
              refY="1.5"
              orient="auto"
            >
              <polygon points="0 0, 3 1.5, 0 3" fill="rgba(46, 196, 118, 0.82)" />
            </marker>
          </defs>
          {(() => {
            const dx = arrow.to.x - arrow.from.x;
            const dy = arrow.to.y - arrow.from.y;
            const len = Math.hypot(dx, dy) || 1;
            const shortenEnd = 0.3;
            const startOffset = 0.14;
            const x1 = arrow.from.x + (dx / len) * startOffset;
            const y1 = arrow.from.y + (dy / len) * startOffset;
            const x2 = arrow.to.x - (dx / len) * shortenEnd;
            const y2 = arrow.to.y - (dy / len) * shortenEnd;
            return (
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="rgba(46, 196, 118, 0.72)"
                strokeWidth="0.14"
                strokeLinecap="round"
                markerEnd="url(#best-move-arrowhead)"
              />
            );
          })()}
        </svg>
      )}

      {/* Classification badge anchored cleanly inside the corner of the destination square */}
      {badgePos && badgeMeta && (
        <div
          className="pointer-events-none absolute z-30 flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#121417] font-mono text-[10px] sm:text-[11px] font-bold shadow-md"
          style={{
            left: `calc(${((badgePos.col + 1) / 8) * 100}% - ${badgePos.col === 7 ? 26 : 16}px)`,
            top: `calc(${(badgePos.row / 8) * 100}% + ${badgePos.row === 0 ? 3 : -4}px)`,
            backgroundColor: badgeMeta.color,
            color:
              badgeMeta.id === 'blunder' || badgeMeta.id === 'miss' || badgeMeta.id === 'great'
                ? '#FFFFFF'
                : '#111317',
          }}
          title={`${badgeMeta.label} (${badgeMeta.symbol})`}
        >
          {badgeMeta.symbol}
        </div>
      )}
    </div>
  );
}

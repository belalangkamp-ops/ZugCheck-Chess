import { useMemo } from 'react';
import { Chess, type Square } from 'chess.js';
import { CATEGORY_META, type MoveCategory } from '../types/chess';
import { useBoardTheme } from '../lib/BoardThemeContext';
import { squareToBoardGridCoords } from '../game/pieceAnimation';
import { usePieceSlideAnimation } from '../game/usePieceSlideAnimation';
import { ChessPiece } from './ChessPieces';
import { BoardArrowsOverlay, type BoardArrowSpec } from './BoardArrowsOverlay';
import { BoardSurfaceOverlay } from './BoardSurfaceOverlay';

interface ChessBoardProps {
  fen: string;
  flipped: boolean;
  lastMove?: { from: string; to: string } | null;
  bestMoveUci?: string | null;
  showBestMoveArrow?: boolean;
  threatMoveUci?: string | null;
  showThreatArrow?: boolean;
  ideaMoveUci?: string | null;
  showIdeaArrow?: boolean;
  previewMoveUci?: string | null;
  coachHighlightSquares?: string[];
  moveCategory?: MoveCategory | null;
  moveBadgeSquare?: string | null;
  highlightStrongMove?: boolean;
  animationDurationMs?: number;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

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
 * Interactive responsive chessboard rendered with SVG pieces, selectable board themes,
 * best-move arrow, last-move highlight, king-in-check highlight, and classification badge.
 */
export function ChessBoard({
  fen,
  flipped,
  lastMove = null,
  bestMoveUci = null,
  showBestMoveArrow = true,
  threatMoveUci = null,
  showThreatArrow = false,
  ideaMoveUci = null,
  showIdeaArrow = false,
  previewMoveUci = null,
  coachHighlightSquares = [],
  moveCategory = null,
  moveBadgeSquare = null,
  highlightStrongMove = false,
  animationDurationMs = 185,
}: ChessBoardProps) {
  const { theme } = useBoardTheme();
  const { layerRef, activeSlide, hiddenDestSquares } = usePieceSlideAnimation(
    fen,
    flipped,
    lastMove,
    animationDurationMs
  );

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

  const arrows = useMemo<BoardArrowSpec[]>(() => {
    const list: BoardArrowSpec[] = [];
    if (showIdeaArrow && ideaMoveUci && ideaMoveUci.length >= 4) {
      list.push({ uci: ideaMoveUci, color: 'orange' });
    }
    if (showBestMoveArrow && bestMoveUci && bestMoveUci.length >= 4) {
      list.push({ uci: bestMoveUci, color: 'green' });
    }
    if (showThreatArrow && threatMoveUci && threatMoveUci.length >= 4) {
      list.push({ uci: threatMoveUci, color: 'red' });
    }
    if (previewMoveUci && previewMoveUci.length >= 4) {
      list.push({ uci: previewMoveUci, color: 'cyan' });
    }
    return list;
  }, [
    showBestMoveArrow,
    bestMoveUci,
    showThreatArrow,
    threatMoveUci,
    showIdeaArrow,
    ideaMoveUci,
    previewMoveUci,
  ]);

  const coachSquareSet = useMemo(() => new Set(coachHighlightSquares), [coachHighlightSquares]);

  const badgePos =
    moveCategory && moveBadgeSquare ? getBadgePosition(moveBadgeSquare, flipped) : null;
  const badgeMeta = moveCategory ? CATEGORY_META[moveCategory] : null;

  return (
    <div
      className="w-full p-[3px] rounded-[10px] transition-[background,box-shadow] duration-200"
      style={{
        background: theme.frameBackground,
        boxShadow: theme.frameShadow,
      }}
      data-testid="chess-board"
      data-fen={fen}
      data-theme={theme.id}
    >
      <div className="relative aspect-square w-full select-none rounded-[7px] overflow-hidden bg-[#0E1017]">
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

              const sqBg =
                isLastFrom || isLastTo
                  ? isLight
                    ? theme.lastMoveLight
                    : theme.lastMoveDark
                  : isLight
                  ? theme.light
                  : theme.dark;

              const coordColor = isLight ? theme.coordOnLight : theme.coordOnDark;
              const isDestHighlight = highlightStrongMove && isLastTo && badgeMeta;
              const isCoachHighlight = coachSquareSet.has(squareName);

              return (
                <div
                  key={squareName}
                  className="relative flex items-center justify-center"
                  style={{
                    backgroundColor: sqBg,
                    boxShadow: isCoachHighlight
                      ? 'inset 0 0 0 3px rgba(34, 211, 238, 0.92)'
                      : isDestHighlight
                      ? `inset 0 0 0 3px ${badgeMeta.color}`
                      : undefined,
                  }}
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
                      className="pointer-events-none absolute top-[2px] left-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none"
                      style={{ color: coordColor }}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File coordinate on bottom row */}
                  {rIdx === 7 && (
                    <span
                      className="pointer-events-none absolute bottom-[2px] right-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none"
                      style={{ color: coordColor }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Piece */}
                  {cell && (
                    <div
                      className={`relative z-10 w-[86%] h-[86%] ${
                        hiddenDestSquares.has(squareName) ? 'opacity-0' : 'opacity-100'
                      }`}
                    >
                      <ChessPiece type={cell.type} color={cell.color} />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Procedural board texture / pattern / Xiangqi lines */}
        <BoardSurfaceOverlay theme={theme} />

        {/* Smooth sliding piece animation overlay */}
        {activeSlide && (
          <div
            ref={layerRef}
            data-testid="piece-slide-layer"
            className="pointer-events-none absolute inset-0 z-[15]"
            aria-hidden="true"
          >
            {activeSlide.slides.map((slide) => {
              const fromCoords = squareToBoardGridCoords(slide.from, flipped);
              const toCoords = squareToBoardGridCoords(slide.to, flipped);
              if (!fromCoords || !toCoords) return null;
              const fromTransform = `translate3d(${fromCoords.col * 100}%, ${fromCoords.row * 100}%, 0)`;
              const toTransform = `translate3d(${toCoords.col * 100}%, ${toCoords.row * 100}%, 0)`;
              return (
                <div key={`${activeSlide.key}-${slide.id}`}>
                  {slide.capturedPiece && (
                    <div
                      data-slide-captured={slide.to}
                      className="absolute top-0 left-0 w-[12.5%] h-[12.5%] flex items-center justify-center"
                      style={{ transform: toTransform }}
                    >
                      <div className="w-[86%] h-[86%]">
                        <ChessPiece
                          type={slide.capturedPiece.type}
                          color={slide.capturedPiece.color}
                        />
                      </div>
                    </div>
                  )}
                  <div
                    data-slide-from={slide.from}
                    data-slide-to={slide.to}
                    className="absolute top-0 left-0 w-[12.5%] h-[12.5%] flex items-center justify-center will-change-transform"
                    style={{ transform: fromTransform }}
                  >
                    <div className="w-[86%] h-[86%]">
                      <ChessPiece type={slide.piece.type} color={slide.piece.color} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Color-coded Chess.com-style Best-Move, Threat & Idea arrows */}
        <BoardArrowsOverlay arrows={arrows} flipped={flipped} idPrefix="chessboard" />

        {/* Classification badge anchored cleanly inside the corner of the destination square */}
        {badgePos && badgeMeta && (
          <div
            className="pointer-events-none absolute z-30 flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#0B0D14] font-mono text-[10px] sm:text-[11px] font-bold"
            style={{
              left: `calc(${((badgePos.col + 1) / 8) * 100}% - ${badgePos.col === 7 ? 26 : 16}px)`,
              top: `calc(${(badgePos.row / 8) * 100}% + ${badgePos.row === 0 ? 3 : -4}px)`,
              backgroundColor: badgeMeta.color,
              boxShadow: highlightStrongMove
                ? `0 0 14px ${badgeMeta.color}`
                : '0 4px 10px rgba(0,0,0,0.45)',
              color:
                badgeMeta.id === 'blunder' || badgeMeta.id === 'miss' || badgeMeta.id === 'great'
                  ? '#FFFFFF'
                  : '#0E1017',
            }}
            title={`${badgeMeta.label} (${badgeMeta.symbol})`}
          >
            {badgeMeta.symbol}
          </div>
        )}
      </div>
    </div>
  );
}

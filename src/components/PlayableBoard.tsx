import { useMemo, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { CATEGORY_META, type MoveCategory } from '../types/chess';
import { ChessPiece } from './ChessPieces';
import { needsPromotion } from '../game/chessRules';
import { squareToBoardGridCoords } from '../game/pieceAnimation';
import { usePieceSlideAnimation } from '../game/usePieceSlideAnimation';
import { useBoardTheme } from '../lib/BoardThemeContext';
import { BoardArrowsOverlay, type BoardArrowSpec } from './BoardArrowsOverlay';
import { BoardSurfaceOverlay } from './BoardSurfaceOverlay';

interface PlayableBoardProps {
  fen: string;
  flipped: boolean;
  /** Which color the local player may move; null = read-only (spectator / game over / retry feedback) */
  movableColor: Color | null;
  lastMove?: { from: string; to: string } | null;
  disabled?: boolean;
  bestMoveUci?: string | null;
  showBestMoveArrow?: boolean;
  threatMoveUci?: string | null;
  showThreatArrow?: boolean;
  ideaMoveUci?: string | null;
  showIdeaArrow?: boolean;
  previewMoveUci?: string | null;
  hintSquare?: string | null;
  moveBadgeCategory?: MoveCategory | null;
  moveBadgeSquare?: string | null;
  onMove: (from: string, to: string, promotion?: PieceSymbol) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const PROMO_PIECES: Array<{ type: PieceSymbol; label: string }> = [
  { type: 'q', label: 'Dame' },
  { type: 'r', label: 'Turm' },
  { type: 'b', label: 'Läufer' },
  { type: 'n', label: 'Springer' },
];

/**
 * Interactive playable chessboard supporting click-to-move, selectable themes,
 * legal destination indicators, capture rings, last-move highlight, check glow,
 * smooth sliding animations, optional hint arrows/badges (Retry mode), and promotion picker.
 */
export function PlayableBoard({
  fen,
  flipped,
  movableColor,
  lastMove = null,
  disabled = false,
  bestMoveUci = null,
  showBestMoveArrow = false,
  threatMoveUci = null,
  showThreatArrow = false,
  ideaMoveUci = null,
  showIdeaArrow = false,
  previewMoveUci = null,
  hintSquare = null,
  moveBadgeCategory = null,
  moveBadgeSquare = null,
  onMove,
}: PlayableBoardProps) {
  const { theme } = useBoardTheme();
  const { layerRef, activeSlide, hiddenDestSquares } = usePieceSlideAnimation(
    fen,
    flipped,
    lastMove,
    185
  );
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: Color;
  } | null>(null);

  const { chess, board, checkedKingSquare } = useMemo(() => {
    let instance: Chess;
    try {
      instance = new Chess(fen);
    } catch {
      instance = new Chess();
    }
    const grid = instance.board();
    let kingSq: Square | null = null;
    if (instance.inCheck()) {
      const turn = instance.turn();
      for (const row of grid) {
        for (const sq of row) {
          if (sq && sq.type === 'k' && sq.color === turn) {
            kingSq = sq.square;
            break;
          }
        }
      }
    }
    return { chess: instance, board: grid, checkedKingSquare: kingSq };
  }, [fen]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || disabled || movableColor === null) {
      return new Map<string, boolean>();
    }
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare, disabled, movableColor]);

  const orderedRanks = flipped ? [...RANKS].reverse() : RANKS;
  const orderedFiles = flipped ? [...FILES].reverse() : FILES;

  const canMoveNow =
    !disabled && movableColor !== null && chess.turn() === movableColor;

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

  const badgePos =
    moveBadgeCategory && moveBadgeSquare
      ? squareToBoardGridCoords(moveBadgeSquare, flipped)
      : null;
  const badgeMeta = moveBadgeCategory ? CATEGORY_META[moveBadgeCategory] : null;

  const handleSquareClick = (sq: Square) => {
    if (!canMoveNow || pendingPromotion) return;

    const piece = chess.get(sq);

    if (selectedSquare && legalTargets.has(sq)) {
      if (needsPromotion(chess, selectedSquare, sq)) {
        setPendingPromotion({
          from: selectedSquare,
          to: sq,
          color: movableColor,
        });
        return;
      }
      const fromSq = selectedSquare;
      setSelectedSquare(null);
      onMove(fromSq, sq);
      return;
    }

    if (piece && piece.color === movableColor) {
      setSelectedSquare((prev) => (prev === sq ? null : sq));
      return;
    }

    setSelectedSquare(null);
  };

  const handleChoosePromotion = (promo: PieceSymbol) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    setSelectedSquare(null);
    onMove(from, to, promo);
  };

  const usesLightLegalDot =
    theme.surfaceEffect === 'neon-grid' ||
    theme.surfaceEffect === 'cosmic' ||
    theme.surfaceEffect === 'hex-cyber' ||
    theme.id === 'antique-bronze-taupe' ||
    theme.id === 'copper-brushed-gold';

  return (
    <div
      className="w-full p-[3px] rounded-[10px] transition-[background,box-shadow] duration-200"
      style={{
        background: theme.frameBackground,
        boxShadow: theme.frameShadow,
      }}
      data-testid="playable-board"
      data-fen={fen}
      data-theme={theme.id}
    >
      <div className="relative aspect-square w-full select-none rounded-[7px] overflow-hidden bg-[#0E1017]">
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {orderedRanks.map((rank, rIdx) =>
            orderedFiles.map((file, fIdx) => {
              const squareName = `${file}${rank}` as Square;
              const fileIdxGlobal = FILES.indexOf(file);
              const rankIdxGlobal = RANKS.indexOf(rank);
              const isLight = (fileIdxGlobal + rankIdxGlobal) % 2 === 0;
              const cell = board[rankIdxGlobal]?.[fileIdxGlobal];

              const isSelected = selectedSquare === squareName;
              const isLastFrom = lastMove?.from === squareName;
              const isLastTo = lastMove?.to === squareName;
              const isChecked = checkedKingSquare === squareName;
              const isHint = hintSquare === squareName;
              const isLegalTarget = legalTargets.has(squareName);
              const isCaptureTarget = legalTargets.get(squareName) === true;

              const sqBg = isSelected
                ? isLight
                  ? theme.selectedLight
                  : theme.selectedDark
                : isLastFrom || isLastTo
                ? isLight
                  ? theme.lastMoveLight
                  : theme.lastMoveDark
                : isLight
                ? theme.light
                : theme.dark;

              const coordColor = isLight ? theme.coordOnLight : theme.coordOnDark;

              return (
                <button
                  key={squareName}
                  type="button"
                  onClick={() => handleSquareClick(squareName)}
                  aria-label={`Feld ${squareName}${cell ? ` (${cell.color === 'w' ? 'Weiß' : 'Schwarz'} ${cell.type.toUpperCase()})` : ''}`}
                  data-square={squareName}
                  style={{
                    backgroundColor: sqBg,
                    boxShadow: isHint
                      ? 'inset 0 0 0 3px rgba(34, 211, 238, 0.95)'
                      : undefined,
                  }}
                  className={`relative flex items-center justify-center p-0 border-0 ${
                    canMoveNow ? 'cursor-pointer' : 'cursor-default'
                  } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-400`}
                >
                  {isChecked && (
                    <div
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(220,38,38,0.85) 0%, rgba(220,38,38,0.35) 55%, transparent 78%)',
                      }}
                    />
                  )}

                  {fIdx === 0 && (
                    <span
                      className="pointer-events-none absolute top-[2px] left-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none"
                      style={{ color: coordColor }}
                    >
                      {rank}
                    </span>
                  )}

                  {rIdx === 7 && (
                    <span
                      className="pointer-events-none absolute bottom-[2px] right-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none"
                      style={{ color: coordColor }}
                    >
                      {file}
                    </span>
                  )}

                  {/* Legal move dot / capture ring */}
                  {isLegalTarget && !isCaptureTarget && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute z-20 w-[26%] h-[26%] rounded-full ${
                        usesLightLegalDot ? 'bg-cyan-200/45' : 'bg-black/28'
                      }`}
                    />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute z-20 inset-[6%] rounded-full border-[4px] ${
                        usesLightLegalDot ? 'border-cyan-200/50' : 'border-black/28'
                      }`}
                    />
                  )}

                  {cell && (
                    <div
                      className={`relative z-10 w-[86%] h-[86%] ${
                        hiddenDestSquares.has(squareName) ? 'opacity-0' : 'opacity-100'
                      }`}
                    >
                      <ChessPiece type={cell.type} color={cell.color} />
                    </div>
                  )}
                </button>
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
        <BoardArrowsOverlay arrows={arrows} flipped={flipped} idPrefix="playable" />

        {/* Optional classification badge (Retry feedback) */}
        {badgePos && badgeMeta && (
          <div
            className="pointer-events-none absolute z-30 flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full border-2 border-[#0B0D14] font-mono text-[10px] sm:text-[11px] font-bold"
            style={{
              left: `calc(${((badgePos.col + 1) / 8) * 100}% - ${badgePos.col === 7 ? 26 : 16}px)`,
              top: `calc(${(badgePos.row / 8) * 100}% + ${badgePos.row === 0 ? 3 : -4}px)`,
              backgroundColor: badgeMeta.color,
              boxShadow: `0 0 14px ${badgeMeta.color}`,
              color:
                badgeMeta.id === 'blunder' ||
                badgeMeta.id === 'miss' ||
                badgeMeta.id === 'great'
                  ? '#FFFFFF'
                  : '#0E1017',
            }}
            title={`${badgeMeta.label} (${badgeMeta.symbol})`}
          >
            {badgeMeta.symbol}
          </div>
        )}

        {/* Promotion Picker Modal Overlay */}
        {pendingPromotion && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Bauernumwandlung wählen"
          >
            <div className="studio-panel rounded-2xl p-4 shadow-2xl space-y-3">
              <div className="text-sm font-semibold text-[#F4F6FC] text-center">
                Bauernumwandlung
              </div>
              <div className="grid grid-cols-4 gap-2">
                {PROMO_PIECES.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleChoosePromotion(item.type)}
                    aria-label={item.label}
                    className="flex flex-col items-center gap-1 p-2 rounded-xl border border-white/10 bg-white/[0.04] hover:border-indigo-400/60 hover:bg-indigo-500/15 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                  >
                    <div className="w-11 h-11">
                      <ChessPiece type={item.type} color={pendingPromotion.color} />
                    </div>
                    <span className="text-[11px] text-[#D8E0F0]">{item.label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="w-full py-1.5 text-xs text-[#8F99B0] hover:text-white"
              >
                Abbrechen
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

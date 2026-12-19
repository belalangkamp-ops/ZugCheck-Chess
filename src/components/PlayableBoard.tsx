import { useMemo, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { ChessPiece } from './ChessPieces';
import { needsPromotion } from '../game/chessRules';

interface PlayableBoardProps {
  fen: string;
  flipped: boolean;
  /** Which color the local player may move; null = read-only (spectator / game over) */
  movableColor: Color | null;
  lastMove?: { from: string; to: string } | null;
  disabled?: boolean;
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
 * Interactive playable chessboard supporting click-to-move, legal destination
 * indicators, capture rings, last-move highlight, check glow, and a promotion picker.
 */
export function PlayableBoard({
  fen,
  flipped,
  movableColor,
  lastMove = null,
  disabled = false,
  onMove,
}: PlayableBoardProps) {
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

  const handleSquareClick = (sq: Square) => {
    if (!canMoveNow || pendingPromotion) return;

    const piece = chess.get(sq);

    // If a legal target is clicked, execute or open promotion picker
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

    // Select own piece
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

  return (
    <div
      className="relative aspect-square w-full select-none rounded-[4px] overflow-hidden border border-[#2D333D] shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
      data-testid="playable-board"
      data-fen={fen}
    >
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
            const isLegalTarget = legalTargets.has(squareName);
            const isCaptureTarget = legalTargets.get(squareName) === true;

            let bgClass = isLight ? 'bg-[#E3DFD3]' : 'bg-[#637F58]';
            if (isSelected) {
              bgClass = isLight ? 'bg-[#C9C767]' : 'bg-[#A1A943]';
            } else if (isLastFrom || isLastTo) {
              bgClass = isLight ? 'bg-[#D6CF7D]' : 'bg-[#94A446]';
            }

            const coordColor = isLight ? 'text-[#556B4B]' : 'text-[#E3DFD3]/90';

            return (
              <button
                key={squareName}
                type="button"
                onClick={() => handleSquareClick(squareName)}
                aria-label={`Feld ${squareName}${cell ? ` (${cell.color === 'w' ? 'Weiß' : 'Schwarz'} ${cell.type.toUpperCase()})` : ''}`}
                data-square={squareName}
                className={`relative flex items-center justify-center p-0 border-0 ${bgClass} ${
                  canMoveNow ? 'cursor-pointer' : 'cursor-default'
                } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7FA650]`}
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
                    className={`pointer-events-none absolute top-[2px] left-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none ${coordColor}`}
                  >
                    {rank}
                  </span>
                )}

                {rIdx === 7 && (
                  <span
                    className={`pointer-events-none absolute bottom-[2px] right-[3px] font-mono text-[9px] sm:text-[10px] font-semibold leading-none ${coordColor}`}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move dot / capture ring */}
                {isLegalTarget && !isCaptureTarget && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute z-20 w-[26%] h-[26%] rounded-full bg-black/28"
                  />
                )}
                {isLegalTarget && isCaptureTarget && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute z-20 inset-[6%] rounded-full border-[4px] border-black/28"
                  />
                )}

                {cell && (
                  <div className="relative z-10 w-[86%] h-[86%]">
                    <ChessPiece type={cell.type} color={cell.color} />
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Promotion Picker Modal Overlay */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Bauernumwandlung wählen"
        >
          <div className="rounded-[4px] border border-[#2F3640] bg-[#181B20] p-4 shadow-xl space-y-3">
            <div className="text-sm font-semibold text-[#F0F3F7] text-center">
              Bauernumwandlung
            </div>
            <div className="grid grid-cols-4 gap-2">
              {PROMO_PIECES.map((item) => (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleChoosePromotion(item.type)}
                  aria-label={item.label}
                  className="flex flex-col items-center gap-1 p-2 rounded-[4px] border border-[#2D333D] bg-[#121417] hover:border-[#7FA650] hover:bg-[#1E251C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                >
                  <div className="w-11 h-11">
                    <ChessPiece type={item.type} color={pendingPromotion.color} />
                  </div>
                  <span className="text-[11px] text-[#C6CDD8]">{item.label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="w-full py-1.5 text-xs text-[#8B94A3] hover:text-[#E8ECF1]"
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

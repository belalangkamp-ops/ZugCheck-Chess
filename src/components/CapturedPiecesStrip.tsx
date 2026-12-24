import type { Color } from 'chess.js';
import type { CapturedPieceType } from '../analysis/material';
import { ChessPiece } from './ChessPieces';

interface CapturedPiecesStripProps {
  /** Color of the pieces that were captured (e.g. 'b' if White captured black pieces) */
  capturedColor: Color;
  pieces: CapturedPieceType[];
  advantagePoints?: number;
  sideLabel?: string;
}

/**
 * Chess.com-style compact row of captured pieces grouped tightly by value
 * plus the net material advantage badge (+1, +3, +5, ...).
 */
export function CapturedPiecesStrip({
  capturedColor,
  pieces,
  advantagePoints = 0,
  sideLabel,
}: CapturedPiecesStripProps) {
  if (pieces.length === 0 && advantagePoints <= 0) {
    return null;
  }

  return (
    <div
      className="inline-flex items-center gap-1.5 min-w-0"
      data-testid={`captured-strip-${capturedColor === 'b' ? 'w' : 'b'}`}
      aria-label={
        sideLabel
          ? `${sideLabel}: ${pieces.length} geschlagene Figuren${advantagePoints > 0 ? `, +${advantagePoints} Material` : ''}`
          : undefined
      }
    >
      {pieces.length > 0 && (
        <div className="inline-flex items-center">
          {pieces.map((type, idx) => {
            const prevSame = idx > 0 && pieces[idx - 1] === type;
            return (
              <span
                key={`${type}-${idx}`}
                className={`inline-block w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  idx === 0 ? '' : prevSame ? '-ml-1.5' : 'ml-0.5'
                }`}
              >
                <ChessPiece type={type} color={capturedColor} />
              </span>
            );
          })}
        </div>
      )}
      {advantagePoints > 0 && (
        <span
          className="font-mono tabular-nums text-[11px] font-semibold text-[#C5D0E6]"
          data-testid={`material-adv-${capturedColor === 'b' ? 'w' : 'b'}`}
        >
          +{advantagePoints}
        </span>
      )}
    </div>
  );
}

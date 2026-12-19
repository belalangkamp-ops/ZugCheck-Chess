import { Chess, type PieceSymbol } from 'chess.js';
import type { PositionEvaluation, ScoreValue } from '../types/chess';
import { singleUciToSan } from './pgnParser';

export interface ThreatDetection {
  uci: string;
  from: string;
  to: string;
  san: string;
  description: string;
  severity: 'mate' | 'winning' | 'pressure';
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3.15,
  r: 5,
  q: 9,
  k: 100,
};

const PIECE_NAMES_DE: Record<PieceSymbol, string> = {
  p: 'Bauer',
  n: 'Springer',
  b: 'Läufer',
  r: 'Turm',
  q: 'Dame',
  k: 'König',
};

/**
 * Builds a legal null-move FEN where the side that just moved (or opponent)
 * gets to move immediately, revealing what they threaten if the active side does nothing.
 * Returns null if the side to move is in check or the game is already over.
 */
export function buildNullMoveThreatFen(fen: string): string | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  if (chess.isGameOver() || chess.inCheck()) {
    return null;
  }

  const parts = chess.fen().split(/\s+/);
  if (parts.length < 4) return null;

  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';

  const nullFen = parts.join(' ');
  try {
    const check = new Chess(nullFen);
    if (check.isGameOver() || check.inCheck()) {
      return null;
    }
    return check.fen();
  } catch {
    return null;
  }
}

/**
 * Fast synchronous tactical threat scan on a board position.
 * Checks for mate-in-1, winning/undefended captures, and safe high-value attacks.
 */
export function detectTacticalThreats(fen: string): ThreatDetection | null {
  const nullFen = buildNullMoveThreatFen(fen);
  if (!nullFen) return null;

  const threatChess = new Chess(nullFen);
  const threatColor = threatChess.turn();
  const defenderColor = threatColor === 'w' ? 'b' : 'w';

  const legalMoves = threatChess.moves({ verbose: true });
  let bestScore = 0;
  let bestThreat: ThreatDetection | null = null;

  for (const m of legalMoves) {
    const uci = `${m.from}${m.to}${m.promotion ?? ''}`;

    // Immediate mate-in-1 threat
    if (m.san.endsWith('#')) {
      return {
        uci,
        from: m.from,
        to: m.to,
        san: m.san,
        description: `Droht direktes Schachmatt mit ${m.san}.`,
        severity: 'mate',
      };
    }

    const testChess = new Chess(nullFen);
    const moved = testChess.move({ from: m.from, to: m.to, promotion: m.promotion });
    if (!moved) continue;

    const targetDefended = testChess.isAttacked(m.to, defenderColor);
    const attackerVal = PIECE_VALUES[m.piece];
    let score = 0;
    let description = '';
    let severity: ThreatDetection['severity'] = 'pressure';

    if (m.captured) {
      const capturedVal = PIECE_VALUES[m.captured];
      const netGain = targetDefended ? capturedVal - attackerVal : capturedVal;

      if (!targetDefended && capturedVal >= 1) {
        score = 220 + capturedVal * 80 + (m.san.endsWith('+') ? 40 : 0);
        severity = capturedVal >= 3 ? 'winning' : 'pressure';
        description = `Droht den ungedeckten ${PIECE_NAMES_DE[m.captured]} auf ${m.to} zu schlagen (${m.san}).`;
      } else if (netGain >= 0.85) {
        score = 180 + netGain * 85 + (m.san.endsWith('+') ? 40 : 0);
        severity = netGain >= 2 ? 'winning' : 'pressure';
        description = `Droht Materialgewinn auf ${m.to} durch ${m.san}.`;
      }
    } else if (m.promotion) {
      score = targetDefended ? 120 : 520;
      severity = 'winning';
      description = `Droht Bauernumwandlung mit ${m.san}.`;
    } else if (!targetDefended) {
      // Check if moving safely attacks an undefended or higher-value enemy piece (e.g. Q/R)
      const board = testChess.board();
      let attackedHighest = 0;
      let attackedPieceName = '';
      let attackedSquare = '';

      for (const row of board) {
        for (const sq of row) {
          if (!sq || sq.color !== defenderColor || sq.type === 'k') continue;
          const sqVal = PIECE_VALUES[sq.type];
          if (sqVal > attackerVal && testChess.isAttacked(sq.square, threatColor)) {
            if (sqVal > attackedHighest) {
              attackedHighest = sqVal;
              attackedPieceName = PIECE_NAMES_DE[sq.type];
              attackedSquare = sq.square;
            }
          }
        }
      }

      if (attackedHighest >= 5) {
        score = 110 + attackedHighest * 12 + (m.san.endsWith('+') ? 45 : 0);
        severity = 'pressure';
        description = `Droht ${m.san} mit Angriff auf ${attackedPieceName} (${attackedSquare}).`;
      }
    }

    if (score > bestScore && score >= 110) {
      bestScore = score;
      bestThreat = {
        uci,
        from: m.from,
        to: m.to,
        san: m.san,
        description,
        severity,
      };
    }
  }

  return bestThreat;
}

/**
 * Combines a Stockfish null-move search result with synchronous tactical detection
 * so even multi-move forks/pins/mate nets appear as a Chess.com red threat arrow.
 */
export function interpretEngineThreat(
  fen: string,
  nullMoveEval: PositionEvaluation | null,
  syncFallback: ThreatDetection | null = detectTacticalThreats(fen),
  currentEvalWhitePerspectiveCp?: number | null
): ThreatDetection | null {
  if (!nullMoveEval || !nullMoveEval.bestMoveUci || nullMoveEval.bestMoveUci.length < 4) {
    return syncFallback;
  }

  const nullFen = buildNullMoveThreatFen(fen);
  if (!nullFen) return null;

  const uci = nullMoveEval.bestMoveUci;
  const from = uci.slice(0, 2);
  const to = uci.slice(2, 4);
  const san = singleUciToSan(nullFen, uci) ?? uci;
  const threatColor = nullMoveEval.sideToMove;

  // 1. Mate threat found by Stockfish on null move (White-perspective: + for White, - for Black)
  if (nullMoveEval.score.mate !== null && nullMoveEval.score.mate !== 0) {
    const mateForThreat =
      threatColor === 'w' ? nullMoveEval.score.mate : -nullMoveEval.score.mate;
    if (mateForThreat > 0) {
      return {
        uci,
        from,
        to,
        san,
        description:
          mateForThreat === 1
            ? `Droht direktes Schachmatt mit ${san}.`
            : `Droht Matt in ${mateForThreat} Zügen mit ${san}.`,
        severity: 'mate',
      };
    }
  }

  // 2. Strong tactical swing from null move (> +1.65 pawns gain compared to before, or decisive capture/check)
  const threatScoreCp = toSidePerspectiveCp(nullMoveEval.score, threatColor);
  const baseThreatCp =
    currentEvalWhitePerspectiveCp !== null && currentEvalWhitePerspectiveCp !== undefined
      ? threatColor === 'w'
        ? currentEvalWhitePerspectiveCp
        : -currentEvalWhitePerspectiveCp
      : null;

  const gainCp =
    threatScoreCp !== null && baseThreatCp !== null
      ? threatScoreCp - baseThreatCp
      : null;

  const chess = new Chess(nullFen);
  let moved: ReturnType<Chess['move']> | null = null;
  try {
    moved = chess.move({
      from,
      to,
      promotion: uci.length >= 5 ? (uci[4] as PieceSymbol) : undefined,
    });
  } catch {
    moved = null;
  }

  if (!moved) return syncFallback;

  const isCaptureOrCheckOrPromo =
    Boolean(moved.captured) || chess.inCheck() || Boolean(moved.promotion);

  if (syncFallback && (syncFallback.severity === 'mate' || syncFallback.severity === 'winning')) {
    if (gainCp !== null && gainCp < 130 && !isCaptureOrCheckOrPromo) {
      return syncFallback;
    }
  }

  if (
    (gainCp !== null && gainCp >= 165) ||
    (isCaptureOrCheckOrPromo && (threatScoreCp === null || threatScoreCp >= 140))
  ) {
    const desc = moved.captured
      ? `Droht ${PIECE_NAMES_DE[moved.captured]} auf ${to} mit ${san} zu gewinnen.`
      : chess.inCheck()
      ? `Droht starkes Schachgebot mit ${san}.`
      : `Droht einen entscheidenden Vorteil mit ${san}.`;

    return {
      uci,
      from,
      to,
      san,
      description: desc,
      severity: gainCp !== null && gainCp >= 280 ? 'winning' : 'pressure',
    };
  }

  return syncFallback;
}

function toSidePerspectiveCp(score: ScoreValue, side: 'w' | 'b'): number | null {
  if (score.mate !== null) {
    if (score.mate === 0) return -10_000;
    const isThreatMating = side === 'w' ? score.mate > 0 : score.mate < 0;
    return isThreatMating ? 10_000 : -10_000;
  }
  if (score.cp === null) return null;
  return side === 'w' ? score.cp : -score.cp;
}

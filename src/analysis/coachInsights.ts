import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type {
  AnalyzedMove,
  GamePhaseId,
  MoveCategory,
  ParsedMove,
  PvLine,
} from '../types/chess';
import { isMaterialSacrificeOrHanging } from './classifyMove';
import { expectedPointsForColor } from './expectedPoints';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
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
 * Classifies whether a given half-move falls into Opening, Middlegame, or Endgame
 * using remaining non-king/non-pawn material and development heuristics.
 */
export function detectMovePhase(move: Pick<ParsedMove, 'fenBefore' | 'moveNumber' | 'openingName'>): GamePhaseId {
  let chess: Chess;
  try {
    chess = new Chess(move.fenBefore);
  } catch {
    return move.moveNumber <= 10 ? 'opening' : 'middlegame';
  }

  let nonPawnMaterial = 0;
  let queenCount = 0;
  let minorMajorCount = 0;
  let backRankUnmoved = 0;

  const grid = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = grid[r]?.[f];
      if (!cell || cell.type === 'k' || cell.type === 'p') continue;
      nonPawnMaterial += PIECE_VALUES[cell.type];
      minorMajorCount += 1;
      if (cell.type === 'q') queenCount += 1;
      if ((cell.color === 'w' && r === 7) || (cell.color === 'b' && r === 0)) {
        if (cell.type === 'n' || cell.type === 'b') {
          backRankUnmoved += 1;
        }
      }
    }
  }

  if (nonPawnMaterial <= 18 || (queenCount === 0 && minorMajorCount <= 4)) {
    return 'endgame';
  }

  if (move.openingName || move.moveNumber <= 9 || (move.moveNumber <= 13 && backRankUnmoved >= 4)) {
    return 'opening';
  }

  return 'middlegame';
}

/**
 * Estimates a Chess.com-style single-game Performance Rating ("Game Rating")
 * from accuracy, critical error counts, and sample size.
 */
export function estimateGamePerformanceElo(params: {
  accuracy: number;
  evaluatedMoveCount: number;
  blunders: number;
  mistakes: number;
  brilliantOrGreat: number;
  playerEloHeader?: string;
}): number {
  const {
    accuracy,
    evaluatedMoveCount,
    blunders,
    mistakes,
    brilliantOrGreat,
    playerEloHeader,
  } = params;

  const clampedAcc = Math.max(0, Math.min(100, accuracy));
  // Smooth curve anchored around Chess.com CAPS expectations:
  // 50% -> ~790, 70% -> ~1320, 80% -> ~1680, 90% -> ~2110, 96% -> ~2400
  let rawElo = 350 + 2250 * Math.pow(clampedAcc / 100, 2.35);

  rawElo -= Math.min(260, blunders * 75 + mistakes * 25);
  rawElo += Math.min(160, brilliantOrGreat * 45);

  // Guard very short games from inflating wildly
  if (evaluatedMoveCount < 8) {
    rawElo = Math.min(rawElo, 2150);
  }

  // Optional gentle prior blend when game PGN declares player's actual rating
  const parsedPrior = playerEloHeader ? Number.parseInt(playerEloHeader, 10) : NaN;
  if (Number.isFinite(parsedPrior) && parsedPrior >= 200 && parsedPrior <= 3200) {
    const priorWeight = evaluatedMoveCount < 10 ? 0.3 : 0.14;
    rawElo = rawElo * (1 - priorWeight) + parsedPrior * priorWeight;
  }

  const rounded = Math.round(rawElo / 50) * 50;
  return Math.max(250, Math.min(2950, rounded));
}

export interface CoachInsight {
  headline: string;
  explanation: string;
  tag: string;
}

function countAttackedValuableTargets(
  chess: Chess,
  fromSquare: Square,
  attackerColor: Color
): PieceSymbol[] {
  const enemy: Color = attackerColor === 'w' ? 'b' : 'w';
  const piece = chess.get(fromSquare);
  if (!piece) return [];

  const attacked: PieceSymbol[] = [];
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.color !== enemy) continue;
      if (cell.type === 'p') continue;
      const attackers = chess.attackers(cell.square, attackerColor);
      if (!attackers.includes(fromSquare)) continue;
      const defenders = chess.attackers(cell.square, enemy);
      const isHigherValue = PIECE_VALUES[cell.type] > PIECE_VALUES[piece.type];
      if (cell.type === 'k' || defenders.length === 0 || isHigherValue) {
        attacked.push(cell.type);
      }
    }
  }
  return attacked;
}

function findHangingOwnPiece(chess: Chess, color: Color): { square: Square; type: PieceSymbol } | null {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  let worst: { square: Square; type: PieceSymbol; value: number } | null = null;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'p' || cell.type === 'k') continue;
      const opp = chess.attackers(cell.square, enemy);
      if (opp.length === 0) continue;
      const def = chess.attackers(cell.square, color);
      const lowestOpp = Math.min(
        ...opp.map((sq) => {
          const p = chess.get(sq);
          return p ? PIECE_VALUES[p.type] : 99;
        })
      );
      const hanging = def.length === 0 || lowestOpp < PIECE_VALUES[cell.type];
      if (hanging && (!worst || PIECE_VALUES[cell.type] > worst.value)) {
        worst = { square: cell.square, type: cell.type, value: PIECE_VALUES[cell.type] };
      }
    }
  }
  return worst ? { square: worst.square, type: worst.type } : null;
}

function countAttackedUndefendedEnemy(chessAfter: Chess, bestUci: string | null, moverColor: Color): string | null {
  if (!bestUci || bestUci.length < 4) return null;
  const enemy: Color = moverColor === 'w' ? 'b' : 'w';
  try {
    const sim = new Chess(chessAfter.fen());
    const moved = sim.move({
      from: bestUci.slice(0, 2),
      to: bestUci.slice(2, 4),
      promotion: bestUci.length >= 5 ? bestUci[4] : undefined,
    });
    if (!moved) return null;
    if (sim.isCheckmate()) return 'erzwingt Matt';
    if (moved.captured) {
      const capName = PIECE_NAMES_DE[moved.captured];
      return `schlägt ${capName} auf ${moved.to}`;
    }
    if (sim.inCheck()) return 'setzt den König unter Schach';
    const forkTargets = countAttackedValuableTargets(sim, moved.to as Square, moverColor);
    if (forkTargets.length >= 2) return 'erzeugt einen Doppelangriff';
  } catch {
    return null;
  }
  return null;
}

/**
 * Generates plain-German Chess.com-Coach-style positional/tactical explanations
 * grounded in board tactics (checks, mates, forks, hanging pieces, sacrifices, EP swings).
 */
export function generateCoachInsight(analyzed: AnalyzedMove): CoachInsight {
  const bestSan = analyzed.deepCheck?.bestMoveSan ?? analyzed.bestMoveSan;
  const bestUci = analyzed.deepCheck?.bestMoveUci ?? analyzed.bestMoveUci;
  const cat: MoveCategory = analyzed.category;
  const moveText = analyzed.san;

  let after: Chess;
  let before: Chess;
  try {
    before = new Chess(analyzed.fenBefore);
    after = new Chess(analyzed.fenAfter);
  } catch {
    return {
      headline: moveText,
      explanation: 'Stellung wurde mit Stockfish bewertet.',
      tag: 'Coach',
    };
  }

  const movedPieceName = PIECE_NAMES_DE[analyzed.piece as PieceSymbol] ?? 'Figur';
  const isMate = after.isCheckmate();
  const isCheck = after.inCheck();
  const forkTargets = countAttackedValuableTargets(after, analyzed.to as Square, analyzed.color);
  const hangingOwn = findHangingOwnPiece(after, analyzed.color);
  const betterHint = countAttackedUndefendedEnemy(before, bestUci, analyzed.color);

  if (cat === 'brilliant') {
    const sacrificed = isMaterialSacrificeOrHanging(
      analyzed.fenBefore,
      analyzed.fenAfter,
      analyzed.uci,
      analyzed.color,
      analyzed.captured
    );
    return {
      headline: isMate
        ? `Brillantes Matt mit ${moveText}!`
        : sacrificed
        ? `Brillantes Opfer mit ${movedPieceName} auf ${analyzed.to}!`
        : `Brillanter Angriffs­zug ${moveText}!`,
      explanation: isCheck
        ? 'Dein Opfer reißt die Königsstellung auf und lässt der Verteidigung keine saubere Antwort.'
        : 'Du stellst Material ein, gewinnst aber entscheidende Initiative und eine überlegene Stellung.',
      tag: 'Taktik-Genie',
    };
  }

  if (cat === 'great') {
    if (isMate) {
      return {
        headline: `Sauberes Schachmatt mit ${moveText}!`,
        explanation: 'Damit beendest du die Partie sofort – stärker geht es nicht.',
        tag: 'Matt-Finale',
      };
    }
    if (forkTargets.length >= 2) {
      return {
        headline: `Einziger Gewinnzug durch Doppelangriff!`,
        explanation: `${moveText} greift gleichzeitig mehrere Ziele an und sichert deinen Vorteil.`,
        tag: 'Einziger Zug',
      };
    }
    return {
      headline: `Starker einziger Zug: ${moveText}`,
      explanation: 'Fast jeder andere Zug hätte den Vorteil deutlich geschmälert – präzise berechnet.',
      tag: 'Präzision',
    };
  }

  if (cat === 'excellent' || cat === 'best') {
    if (analyzed.captured) {
      const capName = PIECE_NAMES_DE[analyzed.captured as PieceSymbol] ?? 'Material';
      return {
        headline: `${capName} stark erobert mit ${moveText}`,
        explanation:
          forkTargets.length >= 2
            ? 'Gleichzeitig erzeugst du weiteren Druck auf gegnerische Figuren.'
            : 'Dieser Zug hält den maximalen Stellungsvorteil sicher fest.',
        tag: 'Optimal',
      };
    }
    if (forkTargets.length >= 2) {
      return {
        headline: `Aktiver Doppelangriff mit ${moveText}`,
        explanation: `Dein ${movedPieceName} setzt gleich mehrere gegnerische Ziele unter Druck.`,
        tag: 'Initiative',
      };
    }
    return {
      headline: cat === 'best' ? `Genau die Top-Wahl: ${moveText}` : `Sehr präzise gespielt: ${moveText}`,
      explanation: isCheck
        ? 'Das Schach schränkt die gegnerischen Optionen sofort spürbar ein.'
        : 'Du verbesserst deine Figurenkoordination ohne spürbaren Bewertungsverlust.',
      tag: cat === 'best' ? 'Top-Zug' : 'Stark',
    };
  }

  if (cat === 'miss') {
    const whyBetter = betterHint && bestSan ? `${bestSan} (${betterHint})` : bestSan;
    return {
      headline: 'Gegner-Fehler nicht bestraft!',
      explanation: whyBetter
        ? `Hier lag mehr auf dem Brett: Mit ${whyBetter} hättest du den gegnerischen Patzer direkt ausgenutzt.`
        : 'Dein Gegner hatte dir zuvor eine Chance eröffnet, die ungenutzt blieb.',
      tag: 'Chance verpasst',
    };
  }

  if (cat === 'mistake' || cat === 'blunder') {
    // Check if player missed forced mate
    const moverHadMate =
      analyzed.evalBefore.score.mate !== null &&
      ((analyzed.color === 'w' && analyzed.evalBefore.score.mate > 0) ||
        (analyzed.color === 'b' && analyzed.evalBefore.score.mate < 0));
    if (moverHadMate) {
      return {
        headline: 'Forciertes Matt übersehen!',
        explanation: bestSan
          ? `Mit ${bestSan} wäre der gegnerische König nicht mehr zu retten gewesen.`
          : 'In dieser Stellung war bereits ein direktes Matt möglich.',
        tag: 'Matt verpasst',
      };
    }

    // Check if opponent now has mate
    const oppGotMate =
      analyzed.evalAfter.score.mate !== null &&
      ((analyzed.color === 'w' && analyzed.evalAfter.score.mate < 0) ||
        (analyzed.color === 'b' && analyzed.evalAfter.score.mate > 0));
    if (oppGotMate) {
      return {
        headline: 'Öffnet ein tödliches Mattnetz!',
        explanation: bestSan
          ? `${moveText} erlaubt dem Gegner ein forciertes Matt – ${bestSan} hätte die Verteidigung gehalten.`
          : `${moveText} macht deinen König sofort mattanfällig.`,
        tag: 'Königssicherheit',
      };
    }

    if (hangingOwn) {
      const lostName = PIECE_NAMES_DE[hangingOwn.type];
      return {
        headline: `${lostName} auf ${hangingOwn.square} hängt!`,
        explanation: bestSan
          ? `Nach ${moveText} ist dein ${lostName} auf ${hangingOwn.square} nicht ausreichend gedeckt. Besser war ${bestSan}.`
          : `Nach ${moveText} steht dein ${lostName} auf ${hangingOwn.square} ungeschützt im Angriff.`,
        tag: 'Figur gefährdet',
      };
    }

    return {
      headline:
        cat === 'blunder'
          ? `Schwerer Patzer: ${moveText}`
          : `Ungenauige Abwicklung mit ${moveText}`,
      explanation:
        betterHint && bestSan
          ? `Stattdessen wäre ${bestSan} deutlich stärker gewesen (${betterHint}).`
          : bestSan
          ? `${bestSan} hätte deine Stellung deutlich stabiler gehalten.`
          : 'Dieser Zug kippt die Bewertung spürbar zugunsten deines Gegners.',
      tag: cat === 'blunder' ? 'Patzer' : 'Fehler',
    };
  }

  if (cat === 'inaccuracy') {
    return {
      headline: `Kleine Ungenauigkeit mit ${moveText}`,
      explanation:
        betterHint && bestSan
          ? `${bestSan} war präziser (${betterHint}).`
          : bestSan
          ? `Mit ${bestSan} hättest du noch etwas mehr Druck aufgebaut.`
          : 'Die Stellung bleibt spielbar, gibt aber etwas Initiative ab.',
      tag: 'Ungenauigkeit',
    };
  }

  if (cat === 'book') {
    return {
      headline: analyzed.openingName
        ? `Theoriezug (${analyzed.openingName})`
        : 'Bekannter Eröffnungszug',
      explanation: 'Solide Entwicklung nach etablierter Meisterpraxis.',
      tag: 'Buchzug',
    };
  }

  if (cat === 'forced') {
    return {
      headline: `Einzig legaler Zug: ${moveText}`,
      explanation: 'Es stand keine andere Regel-Option zur Verfügung.',
      tag: 'Erzwungen',
    };
  }

  const moverEp = expectedPointsForColor(analyzed.whiteEpAfter, analyzed.color);
  return {
    headline: `Solider Zug: ${moveText}`,
    explanation:
      moverEp >= 0.6
        ? 'Hält deinen Stellungsvorteil ruhig zusammen.'
        : 'Entwickelt die Partie geordnet weiter.',
    tag: 'Solide',
  };
}

export interface LineReplayStep {
  plyOffset: number;
  uci: string;
  san: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  captured?: string;
  flags: string;
}

/**
 * Expands a Stockfish PV line into replayable board steps starting from `startFen`.
 */
export function buildLineReplaySteps(
  startFen: string,
  line: PvLine | null | undefined,
  maxSteps = 8
): LineReplayStep[] {
  if (!line || line.uciMoves.length === 0) return [];
  let chess: Chess;
  try {
    chess = new Chess(startFen);
  } catch {
    return [];
  }

  const steps: LineReplayStep[] = [];
  for (let i = 0; i < Math.min(line.uciMoves.length, maxSteps); i++) {
    const uci = line.uciMoves[i];
    if (!uci || uci.length < 4) break;
    const fenBefore = chess.fen();
    try {
      const moved = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length >= 5 ? uci[4] : undefined,
      });
      if (!moved) break;
      steps.push({
        plyOffset: i,
        uci,
        san: moved.san,
        from: moved.from,
        to: moved.to,
        fenBefore,
        fenAfter: chess.fen(),
        captured: moved.captured,
        flags: moved.flags,
      });
    } catch {
      break;
    }
  }
  return steps;
}

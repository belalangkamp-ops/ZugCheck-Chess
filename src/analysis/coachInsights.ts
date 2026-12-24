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

export type CoachPersonaId = 'classic' | 'tactician' | 'professor';

export interface CoachPersona {
  id: CoachPersonaId;
  name: string;
  role: string;
}

export const COACH_PERSONAS: CoachPersona[] = [
  { id: 'classic', name: 'Coach Viktor', role: 'Klassisch' },
  { id: 'tactician', name: 'Coach Maja', role: 'Taktik' },
  { id: 'professor', name: 'Prof. Arndt', role: 'Strategie' },
];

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
  /** Optional board squares involved in the motif (e.g. hanging piece, fork target, pinned piece) */
  highlightSquares?: string[];
}

function countAttackedValuableTargets(
  chess: Chess,
  fromSquare: Square,
  attackerColor: Color
): { type: PieceSymbol; square: Square }[] {
  const enemy: Color = attackerColor === 'w' ? 'b' : 'w';
  const piece = chess.get(fromSquare);
  if (!piece) return [];

  const attacked: { type: PieceSymbol; square: Square }[] = [];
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
        attacked.push({ type: cell.type, square: cell.square });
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

/**
 * Detects whether the moved sliding piece (B/R/Q) pins an enemy piece toward the enemy King or Queen.
 */
function detectPinMotif(
  chess: Chess,
  fromSquare: Square,
  attackerColor: Color
): { pinnedType: PieceSymbol; pinnedSquare: Square; behindType: PieceSymbol } | null {
  const mover = chess.get(fromSquare);
  if (!mover || (mover.type !== 'b' && mover.type !== 'r' && mover.type !== 'q')) {
    return null;
  }
  const enemy: Color = attackerColor === 'w' ? 'b' : 'w';
  const files = 'abcdefgh';
  const f0 = files.indexOf(fromSquare[0]);
  const r0 = Number.parseInt(fromSquare[1], 10) - 1;

  const diagDirs = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const orthoDirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const dirs =
    mover.type === 'b'
      ? diagDirs
      : mover.type === 'r'
      ? orthoDirs
      : [...diagDirs, ...orthoDirs];

  for (const [df, dr] of dirs) {
    let firstEnemy: { square: Square; type: PieceSymbol } | null = null;
    for (let step = 1; step < 8; step++) {
      const f = f0 + df * step;
      const r = r0 + dr * step;
      if (f < 0 || f > 7 || r < 0 || r > 7) break;
      const sq = `${files[f]}${r + 1}` as Square;
      const cell = chess.get(sq);
      if (!cell) continue;
      if (cell.color === attackerColor) break;
      if (!firstEnemy) {
        firstEnemy = { square: sq, type: cell.type };
      } else {
        if (
          (cell.type === 'k' || (cell.type === 'q' && firstEnemy.type !== 'q')) &&
          firstEnemy.type !== 'k' &&
          firstEnemy.type !== 'p' &&
          enemy === cell.color
        ) {
          return {
            pinnedType: firstEnemy.type,
            pinnedSquare: firstEnemy.square,
            behindType: cell.type,
          };
        }
        break;
      }
    }
  }
  return null;
}

function countAttackedUndefendedEnemy(
  chessBefore: Chess,
  bestUci: string | null,
  moverColor: Color
): string | null {
  if (!bestUci || bestUci.length < 4) return null;
  try {
    const sim = new Chess(chessBefore.fen());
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
    const pin = detectPinMotif(sim, moved.to as Square, moverColor);
    if (pin) return `fesselt ${PIECE_NAMES_DE[pin.pinnedType]} auf ${pin.pinnedSquare}`;
  } catch {
    return null;
  }
  return null;
}

function applyPersonaFlavor(
  insight: CoachInsight,
  persona: CoachPersonaId,
  category: MoveCategory
): CoachInsight {
  if (persona === 'classic') return insight;

  if (persona === 'tactician') {
    if (category === 'brilliant' || category === 'great') {
      return {
        ...insight,
        explanation: `${insight.explanation} Genau solche taktischen Schläge entscheiden Partien.`,
      };
    }
    if (category === 'blunder' || category === 'mistake' || category === 'miss') {
      return {
        ...insight,
        explanation: `${insight.explanation} Tipp: Immer erst Schachs, Schlagzüge und Drohungen prüfen!`,
      };
    }
  }

  if (persona === 'professor') {
    if (category === 'book' || category === 'good' || category === 'best' || category === 'excellent') {
      return {
        ...insight,
        explanation: `${insight.explanation} Strukturell und positionell sauber im Plan.`,
      };
    }
    if (category === 'blunder' || category === 'mistake') {
      return {
        ...insight,
        explanation: `${insight.explanation} Achte vor dem Ziehen auf die Felderdeckung deiner aktivsten Figuren.`,
      };
    }
  }

  return insight;
}

/**
 * Generates plain-German Chess.com-Coach-style positional/tactical explanations
 * grounded in board tactics (checks, mates, forks, pins, hanging pieces, sacrifices, EP swings).
 */
export function generateCoachInsight(
  analyzed: AnalyzedMove,
  persona: CoachPersonaId = 'classic'
): CoachInsight {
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
  const pinMotif = detectPinMotif(after, analyzed.to as Square, analyzed.color);
  const hangingOwn = findHangingOwnPiece(after, analyzed.color);
  const betterHint = countAttackedUndefendedEnemy(before, bestUci, analyzed.color);
  const bestDestSq = bestUci && bestUci.length >= 4 ? bestUci.slice(2, 4) : undefined;

  const wrap = (ins: CoachInsight): CoachInsight => applyPersonaFlavor(ins, persona, cat);

  if (cat === 'brilliant') {
    const sacrificed = isMaterialSacrificeOrHanging(
      analyzed.fenBefore,
      analyzed.fenAfter,
      analyzed.uci,
      analyzed.color,
      analyzed.captured
    );
    return wrap({
      headline: isMate
        ? `Brillantes Matt mit ${moveText}!`
        : sacrificed
        ? `Brillantes Opfer mit ${movedPieceName} auf ${analyzed.to}!`
        : `Brillanter Angriffs­zug ${moveText}!`,
      explanation: isCheck
        ? 'Dein Opfer reißt die Königsstellung auf und lässt der Verteidigung keine saubere Antwort.'
        : 'Du stellst Material ein, gewinnst aber entscheidende Initiative und eine überlegene Stellung.',
      tag: 'Taktik-Genie',
      highlightSquares: [analyzed.to],
    });
  }

  if (cat === 'great') {
    if (isMate) {
      return wrap({
        headline: `Sauberes Schachmatt mit ${moveText}!`,
        explanation: 'Damit beendest du die Partie sofort – stärker geht es nicht.',
        tag: 'Matt-Finale',
        highlightSquares: [analyzed.to],
      });
    }
    if (forkTargets.length >= 2) {
      return wrap({
        headline: `Einziger Gewinnzug durch Doppelangriff!`,
        explanation: `${moveText} greift gleichzeitig mehrere Ziele an und sichert deinen Vorteil.`,
        tag: 'Einziger Zug',
        highlightSquares: [analyzed.to, ...forkTargets.map((t) => t.square)],
      });
    }
    if (pinMotif) {
      return wrap({
        headline: `Starke Fesselung mit ${moveText}!`,
        explanation: `${movedPieceName} auf ${analyzed.to} fesselt ${PIECE_NAMES_DE[pinMotif.pinnedType]} auf ${pinMotif.pinnedSquare} gegen den ${PIECE_NAMES_DE[pinMotif.behindType]}.`,
        tag: 'Fesselung',
        highlightSquares: [analyzed.to, pinMotif.pinnedSquare],
      });
    }
    return wrap({
      headline: `Starker einziger Zug: ${moveText}`,
      explanation: 'Fast jeder andere Zug hätte den Vorteil deutlich geschmälert – präzise berechnet.',
      tag: 'Präzision',
      highlightSquares: [analyzed.to],
    });
  }

  if (cat === 'excellent' || cat === 'best') {
    if (analyzed.captured) {
      const capName = PIECE_NAMES_DE[analyzed.captured as PieceSymbol] ?? 'Material';
      return wrap({
        headline: `${capName} stark erobert mit ${moveText}`,
        explanation:
          forkTargets.length >= 2
            ? 'Gleichzeitig erzeugst du weiteren Druck auf gegnerische Figuren.'
            : 'Dieser Zug hält den maximalen Stellungsvorteil sicher fest.',
        tag: 'Optimal',
        highlightSquares: [analyzed.to],
      });
    }
    if (forkTargets.length >= 2) {
      return wrap({
        headline: `Aktiver Doppelangriff mit ${moveText}`,
        explanation: `Dein ${movedPieceName} setzt gleich mehrere gegnerische Ziele unter Druck.`,
        tag: 'Initiative',
        highlightSquares: [analyzed.to, ...forkTargets.map((t) => t.square)],
      });
    }
    if (pinMotif) {
      return wrap({
        headline: `Fesselung auf ${pinMotif.pinnedSquare} mit ${moveText}`,
        explanation: `Dein ${movedPieceName} bindet den gegnerischen ${PIECE_NAMES_DE[pinMotif.pinnedType]} wirkungsvoll.`,
        tag: 'Fesselung',
        highlightSquares: [analyzed.to, pinMotif.pinnedSquare],
      });
    }
    return wrap({
      headline: cat === 'best' ? `Genau die Top-Wahl: ${moveText}` : `Sehr präzise gespielt: ${moveText}`,
      explanation: isCheck
        ? 'Das Schach schränkt die gegnerischen Optionen sofort spürbar ein.'
        : 'Du verbesserst deine Figurenkoordination ohne spürbaren Bewertungsverlust.',
      tag: cat === 'best' ? 'Top-Zug' : 'Stark',
      highlightSquares: [analyzed.to],
    });
  }

  if (cat === 'miss') {
    const whyBetter = betterHint && bestSan ? `${bestSan} (${betterHint})` : bestSan;
    return wrap({
      headline: 'Gegner-Fehler nicht bestraft!',
      explanation: whyBetter
        ? `Hier lag mehr auf dem Brett: Mit ${whyBetter} hättest du den gegnerischen Patzer direkt ausgenutzt.`
        : 'Dein Gegner hatte dir zuvor eine Chance eröffnet, die ungenutzt blieb.',
      tag: 'Chance verpasst',
      highlightSquares: bestDestSq ? [bestDestSq] : undefined,
    });
  }

  if (cat === 'mistake' || cat === 'blunder') {
    const moverHadMate =
      analyzed.evalBefore.score.mate !== null &&
      ((analyzed.color === 'w' && analyzed.evalBefore.score.mate > 0) ||
        (analyzed.color === 'b' && analyzed.evalBefore.score.mate < 0));
    if (moverHadMate) {
      return wrap({
        headline: 'Forciertes Matt übersehen!',
        explanation: bestSan
          ? `Mit ${bestSan} wäre der gegnerische König nicht mehr zu retten gewesen.`
          : 'In dieser Stellung war bereits ein direktes Matt möglich.',
        tag: 'Matt verpasst',
        highlightSquares: bestDestSq ? [bestDestSq] : undefined,
      });
    }

    const oppGotMate =
      analyzed.evalAfter.score.mate !== null &&
      ((analyzed.color === 'w' && analyzed.evalAfter.score.mate < 0) ||
        (analyzed.color === 'b' && analyzed.evalAfter.score.mate > 0));
    if (oppGotMate) {
      return wrap({
        headline: 'Öffnet ein tödliches Mattnetz!',
        explanation: bestSan
          ? `${moveText} erlaubt dem Gegner ein forciertes Matt – ${bestSan} hätte die Verteidigung gehalten.`
          : `${moveText} macht deinen König sofort mattanfällig.`,
        tag: 'Königssicherheit',
        highlightSquares: [analyzed.to],
      });
    }

    if (hangingOwn) {
      const lostName = PIECE_NAMES_DE[hangingOwn.type];
      return wrap({
        headline: `${lostName} auf ${hangingOwn.square} hängt!`,
        explanation: bestSan
          ? `Nach ${moveText} ist dein ${lostName} auf ${hangingOwn.square} nicht ausreichend gedeckt. Besser war ${bestSan}.`
          : `Nach ${moveText} steht dein ${lostName} auf ${hangingOwn.square} ungeschützt im Angriff.`,
        tag: 'Figur gefährdet',
        highlightSquares: [hangingOwn.square],
      });
    }

    return wrap({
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
      highlightSquares: bestDestSq ? [bestDestSq] : [analyzed.to],
    });
  }

  if (cat === 'inaccuracy') {
    return wrap({
      headline: `Kleine Ungenauigkeit mit ${moveText}`,
      explanation:
        betterHint && bestSan
          ? `${bestSan} war präziser (${betterHint}).`
          : bestSan
          ? `Mit ${bestSan} hättest du noch etwas mehr Druck aufgebaut.`
          : 'Die Stellung bleibt spielbar, gibt aber etwas Initiative ab.',
      tag: 'Ungenauigkeit',
      highlightSquares: bestDestSq ? [bestDestSq] : undefined,
    });
  }

  if (cat === 'book') {
    return wrap({
      headline: analyzed.openingName
        ? `Theoriezug (${analyzed.openingName})`
        : 'Bekannter Eröffnungszug',
      explanation: 'Solide Entwicklung nach etablierter Meisterpraxis.',
      tag: 'Buchzug',
    });
  }

  if (cat === 'forced') {
    return wrap({
      headline: `Einzig legaler Zug: ${moveText}`,
      explanation: 'Es stand keine andere Regel-Option zur Verfügung.',
      tag: 'Erzwungen',
    });
  }

  const moverEp = expectedPointsForColor(analyzed.whiteEpAfter, analyzed.color);
  return wrap({
    headline: `Solider Zug: ${moveText}`,
    explanation:
      moverEp >= 0.6
        ? 'Hält deinen Stellungsvorteil ruhig zusammen.'
        : 'Entwickelt die Partie geordnet weiter.',
    tag: 'Solide',
  });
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

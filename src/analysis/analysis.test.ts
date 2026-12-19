import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEpLoss,
  formatScore,
  formatScoreCompact,
  moveAccuracyFromEpLoss,
  scoreToEvalBarPercent,
  scoreToWhiteExpectedPoints,
} from './expectedPoints';
import { lookupOpeningBook, detectGameOpening } from './openings';
import { parsePgnGame, uciMovesToSan } from './pgnParser';
import { classifyMove, isMaterialSacrificeOrHanging } from './classifyMove';
import { parseBestMoveLine, parseUciInfoLine } from '../engine/uciParser';
import type { PositionEvaluation, PvLine } from '../types/chess';

function makeEval(
  fen: string,
  sideToMove: 'w' | 'b',
  whiteEp: number,
  bestMoveUci: string | null,
  cp: number | null,
  mate: number | null = null,
  secondLineEp?: number
): PositionEvaluation {
  const lines: PvLine[] = [
    {
      multipv: 1,
      depth: 15,
      score: { cp, mate },
      whiteEp,
      uciMoves: bestMoveUci ? [bestMoveUci] : [],
      sanMoves: [],
    },
  ];
  if (secondLineEp !== undefined) {
    lines.push({
      multipv: 2,
      depth: 15,
      score: { cp: 0, mate: null },
      whiteEp: secondLineEp,
      uciMoves: ['a2a3'],
      sanMoves: ['a3'],
    });
  }
  return {
    fen,
    depth: 15,
    sideToMove,
    lines,
    bestMoveUci,
    score: { cp, mate },
    whiteEp,
  };
}

test('sigmoid expected points maps equal, winning, losing, and mate scores', () => {
  const eq = scoreToWhiteExpectedPoints({ cp: 0, mate: null });
  assert.ok(Math.abs(eq - 0.5) < 1e-6);

  const plusTwo = scoreToWhiteExpectedPoints({ cp: 200, mate: null });
  assert.ok(plusTwo > 0.65 && plusTwo < 0.72);

  const minusTwo = scoreToWhiteExpectedPoints({ cp: -200, mate: null });
  assert.ok(Math.abs(plusTwo + minusTwo - 1) < 1e-6);

  assert.equal(scoreToWhiteExpectedPoints({ cp: null, mate: 3 }), 1);
  assert.equal(scoreToWhiteExpectedPoints({ cp: null, mate: -4 }), 0);
  assert.equal(scoreToWhiteExpectedPoints({ cp: null, mate: 0 }, 'w'), 0);
  assert.equal(scoreToWhiteExpectedPoints({ cp: null, mate: 0 }, 'b'), 1);
});

test('formatScore handles centipawns and forced mates properly', () => {
  assert.equal(formatScore({ cp: 125, mate: null }), '+1,25');
  assert.equal(formatScore({ cp: -80, mate: null }), '-0,80');
  assert.equal(formatScore({ cp: 0, mate: null }), '0,00');
  assert.equal(formatScore({ cp: null, mate: 3 }), '#3');
  assert.equal(formatScore({ cp: null, mate: -4 }), '-#4');
  assert.equal(formatScoreCompact({ cp: null, mate: -4 }), 'M4');
  assert.equal(scoreToEvalBarPercent({ cp: null, mate: 2 }), 100);
  assert.equal(scoreToEvalBarPercent({ cp: null, mate: -2 }), 0);
});

test('calculateEpLoss clamps loss for both White and Black', () => {
  assert.ok(Math.abs(calculateEpLoss(0.6, 0.4, 'w') - 0.2) < 1e-6);
  assert.equal(calculateEpLoss(0.4, 0.6, 'w'), 0);
  // For Black, lower White EP is better; higher White EP is a loss
  assert.ok(Math.abs(calculateEpLoss(0.3, 0.55, 'b') - 0.25) < 1e-6);
  assert.equal(calculateEpLoss(0.6, 0.3, 'b'), 0);
});

test('accuracy approaches 100 for zero loss and drops for blunders', () => {
  assert.ok(moveAccuracyFromEpLoss(0) > 99);
  assert.ok(moveAccuracyFromEpLoss(0.25) < 40);
});

test('parseUciInfoLine normalizes scores to White perspective', () => {
  const wInfo = parseUciInfoLine(
    'info depth 14 multipv 1 score cp 120 pv e2e4 e7e5 g1f3',
    'w'
  );
  assert.ok(wInfo);
  assert.equal(wInfo.depth, 14);
  assert.equal(wInfo.score?.cp, 120);
  assert.deepEqual(wInfo.pv, ['e2e4', 'e7e5', 'g1f3']);

  const bInfo = parseUciInfoLine(
    'info depth 16 multipv 2 score cp -95 pv c7c5 g1f3',
    'b'
  );
  assert.ok(bInfo);
  assert.equal(bInfo.multipv, 2);
  assert.equal(bInfo.score?.cp, 95);

  const mateBlack = parseUciInfoLine(
    'info depth 12 score mate 3 pv d8h4',
    'b'
  );
  assert.equal(mateBlack?.score?.mate, -3);

  assert.equal(parseBestMoveLine('bestmove e2e4 ponder e7e5'), 'e2e4');
  assert.equal(parseBestMoveLine('bestmove (none)'), null);
});

test('opening book detects famous openings accurately', () => {
  const match = lookupOpeningBook(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  assert.equal(match.inBook, true);
  assert.match(match.name ?? '', /Italienisch/);

  const unknown = lookupOpeningBook(['h4', 'a5', 'Rh3']);
  assert.equal(unknown.inBook, false);

  const deepest = detectGameOpening(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6', 'h3']);
  assert.ok(deepest && deepest.includes('Najdorf'));
});

test('parsePgnGame parses Morphy Opera Game and rejects empty/invalid PGN', () => {
  const parsed = parsePgnGame(
    '1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5'
  );
  assert.equal(parsed.moves.length, 10);
  assert.equal(parsed.moves[0].san, 'e4');
  assert.equal(parsed.moves[0].uci, 'e2e4');
  assert.equal(parsed.moves[0].openingName !== undefined, true);
  assert.deepEqual(
    uciMovesToSan(parsed.initialFen, ['e2e4', 'e7e5', 'g1f3']),
    ['e4', 'e5', 'Nf3']
  );

  assert.throws(() => parsePgnGame('   '));
  assert.throws(() => parsePgnGame('1. notamove ???'));
});

test('classifyMove covers Forced, Book, Brilliant, Great, Miss, and EP bands', () => {
  const parsed = parsePgnGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5');
  const move = parsed.moves[0];

  // Forced
  assert.equal(
    classifyMove({
      move: { ...move, legalMovesCount: 1 },
      evalBefore: makeEval(move.fenBefore, 'w', 0.5, 'e2e4', 0),
      evalAfter: makeEval(move.fenAfter, 'b', 0.5, 'e7e5', 0),
      inOpeningBook: false,
    }).category,
    'forced'
  );

  // Book
  assert.equal(
    classifyMove({
      move,
      evalBefore: makeEval(move.fenBefore, 'w', 0.52, 'e2e4', 20),
      evalAfter: makeEval(move.fenAfter, 'b', 0.52, 'e7e5', 20),
      inOpeningBook: true,
    }).category,
    'book'
  );

  // Brilliant
  assert.equal(
    classifyMove({
      move,
      evalBefore: makeEval(move.fenBefore, 'w', 0.62, 'e2e4', 140),
      evalAfter: makeEval(move.fenAfter, 'b', 0.62, 'e7e5', 140),
      inOpeningBook: false,
      isSacrificeOverride: true,
    }).category,
    'brilliant'
  );

  // Brilliant must NOT trigger if already completely won (>= 0.85)
  assert.equal(
    classifyMove({
      move,
      evalBefore: makeEval(move.fenBefore, 'w', 0.92, 'e2e4', 650),
      evalAfter: makeEval(move.fenAfter, 'b', 0.92, 'e7e5', 650),
      inOpeningBook: false,
      isSacrificeOverride: true,
    }).category,
    'best'
  );

  // Great (clear MultiPV gap >= 0.14)
  assert.equal(
    classifyMove({
      move,
      evalBefore: makeEval(move.fenBefore, 'w', 0.68, 'e2e4', 200, null, 0.45),
      evalAfter: makeEval(move.fenAfter, 'b', 0.68, 'e7e5', 200),
      inOpeningBook: false,
      isSacrificeOverride: false,
    }).category,
    'great'
  );

  // Miss (opponent erred, player lost >= 0.10 EP)
  assert.equal(
    classifyMove({
      move,
      evalBefore: makeEval(move.fenBefore, 'w', 0.72, 'd2d4', 250),
      evalAfter: makeEval(move.fenAfter, 'b', 0.52, 'e7e5', 20),
      inOpeningBook: false,
      previousMoveWasError: true,
      previousMoveEpLoss: 0.18,
    }).category,
    'miss'
  );

  // Standard EP bands (non-bestMoveUci)
  const cases: Array<[number, string]> = [
    [0.51, 'excellent'], // 0.01 loss
    [0.485, 'good'],     // 0.035 loss
    [0.44, 'inaccuracy'], // 0.08 loss
    [0.37, 'mistake'],   // 0.15 loss
    [0.25, 'blunder'],   // 0.27 loss
  ];
  for (const [afterEp, expected] of cases) {
    const res = classifyMove({
      move,
      evalBefore: makeEval(move.fenBefore, 'w', 0.52, 'd2d4', 20),
      evalAfter: makeEval(move.fenAfter, 'b', afterEp, 'e7e5', -100),
      inOpeningBook: false,
      isSacrificeOverride: false,
    });
    assert.equal(res.category, expected);
  }
});

test('isMaterialSacrificeOrHanging detects Morphy Opera Game queen sacrifice 16. Qb8+', () => {
  const opera = parsePgnGame(
    `1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
     8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
     14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#`
  );
  const qb8 = opera.moves[30]; // 16. Qb8+
  assert.equal(qb8.san, 'Qb8+');
  assert.equal(
    isMaterialSacrificeOrHanging(qb8.fenBefore, qb8.fenAfter, qb8.uci, qb8.color, qb8.captured),
    true
  );
});

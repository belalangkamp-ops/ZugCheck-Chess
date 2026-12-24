import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getFastForwardStepDelayMs,
  getFocusedPlies,
  getHighlightCallout,
  getKeyMomentCallout,
  getNextFocusedPly,
  getPrevFocusedPly,
  isStrongHighlightCategory,
} from './reviewHighlights';
import { BOARD_THEMES, getBoardTheme } from '../lib/boardThemes';
import {
  calculateAdaptiveBotThinkMs,
  classifyPlayerMoveQualityFromEpLoss,
} from '../engine/botConfig';
import { classifyMove } from './classifyMove';
import { parsePgnGame } from './pgnParser';
import type { AnalyzedMove, PositionEvaluation } from '../types/chess';

function mockMove(ply: number, color: 'w' | 'b', category: AnalyzedMove['category']): AnalyzedMove {
  return { ply, color, category } as AnalyzedMove;
}

test('getFocusedPlies filters to own color and selects only Brilliant/Great/Excellent highlights', () => {
  const moves = [
    mockMove(0, 'w', 'book'),
    mockMove(1, 'b', 'excellent'),
    mockMove(2, 'w', 'good'),
    mockMove(3, 'b', 'blunder'),
    mockMove(4, 'w', 'great'),
    mockMove(5, 'b', 'best'),
    mockMove(6, 'w', 'excellent'),
    mockMove(7, 'b', 'brilliant'),
    mockMove(8, 'w', 'brilliant'),
    mockMove(9, 'b', 'mistake'),
  ];

  assert.deepEqual(getFocusedPlies(moves, 'w', 'highlights'), [4, 6, 8]);
  assert.deepEqual(getFocusedPlies(moves, 'b', 'highlights'), [1, 7]);
  assert.deepEqual(getFocusedPlies(moves, 'all', 'highlights'), [1, 4, 6, 7, 8]);
  assert.deepEqual(getFocusedPlies(moves, 'b', 'mistakes'), [3, 9]);
  assert.deepEqual(getFocusedPlies(moves, 'w', 'all'), [0, 2, 4, 6, 8]);
  assert.deepEqual(getFocusedPlies(moves, 'b', 'filtered'), [1, 3, 7, 9]);
  assert.deepEqual(getFocusedPlies(moves, 'w', 'filtered'), [4, 6, 8]);
});

test('getKeyMomentCallout covers both Top-Züge and Fehler/Übersehenes while preserving getHighlightCallout', () => {
  assert.equal(getKeyMomentCallout('brilliant')?.kind, 'highlight');
  assert.equal(getKeyMomentCallout('miss')?.kind, 'error');
  assert.ok(getKeyMomentCallout('miss')?.title.includes('Übersehene Chance'));
  assert.equal(getKeyMomentCallout('blunder')?.kind, 'error');
  assert.equal(getKeyMomentCallout('book'), null);
});

test('getFastForwardStepDelayMs paces short and long replay gaps smoothly', () => {
  assert.equal(getFastForwardStepDelayMs(1), 0);
  assert.equal(getFastForwardStepDelayMs(4), 190);
  assert.equal(getFastForwardStepDelayMs(8), 135);
  assert.ok(getFastForwardStepDelayMs(25) >= 70 && getFastForwardStepDelayMs(25) <= 110);
});

test('getNextFocusedPly and getPrevFocusedPly step cleanly between highlights', () => {
  const plies = [4, 12, 20];
  assert.equal(getNextFocusedPly(plies, -1), 4);
  assert.equal(getNextFocusedPly(plies, 4), 12);
  assert.equal(getNextFocusedPly(plies, 12), 20);
  assert.equal(getNextFocusedPly(plies, 20), null);

  assert.equal(getPrevFocusedPly(plies, 20), 12);
  assert.equal(getPrevFocusedPly(plies, 12), 4);
  assert.equal(getPrevFocusedPly(plies, 4), null);
});

test('getHighlightCallout returns German callout only for Brilliant, Great, and Excellent', () => {
  assert.ok(getHighlightCallout('brilliant')?.title.includes('Brillant'));
  assert.ok(getHighlightCallout('great')?.title.includes('Großartig'));
  assert.ok(getHighlightCallout('excellent')?.title.includes('Exzellent'));
  assert.equal(getHighlightCallout('good'), null);
  assert.equal(getHighlightCallout('blunder'), null);
  assert.equal(isStrongHighlightCategory('great'), true);
  assert.equal(isStrongHighlightCategory('book'), false);
});

test('boardThemes exposes exactly 25 numbered designs (1..25) including Xiangqi and safe fallback', () => {
  assert.equal(BOARD_THEMES.length, 25);
  const ids = new Set(BOARD_THEMES.map((t) => t.id));
  const numbers = BOARD_THEMES.map((t) => t.number);
  assert.equal(ids.size, 25);
  assert.deepEqual(
    numbers,
    Array.from({ length: 25 }, (_, idx) => idx + 1)
  );
  assert.equal(BOARD_THEMES[0].id, 'classic-warm-wood');
  assert.equal(getBoardTheme('xiangqi-wood').number, 21);
  assert.equal(getBoardTheme('xiangqi-wood').surfaceEffect, 'xiangqi');
  assert.equal(getBoardTheme('xiangqi-wood').pieceTheme.style, 'xiangqi');
  assert.equal(getBoardTheme('neon-cyber-blue-gold').pieceTheme.style, 'neon-wire');
  assert.equal(getBoardTheme('hexagon-cyber-teal').surfaceEffect, 'hex-cyber');
  assert.equal(getBoardTheme('checkerboard-bw-diagonal').number, 25);
  assert.equal(getBoardTheme('checkerboard-bw-diagonal').surfaceEffect, 'diagonal-flare');
  // Legacy & unknown IDs safely fall back to theme #1
  assert.equal(getBoardTheme('classic-green').id, 'classic-warm-wood');
  assert.equal(getBoardTheme('unknown-id').id, 'classic-warm-wood');
});

test('calculateAdaptiveBotThinkMs thinks noticeably longer after strong player moves', () => {
  const base = {
    ply: 18,
    timeControl: '10+0' as const,
    botClockMs: 540_000,
    legalMovesCount: 28,
    inCheck: false,
    lastMoveWasCapture: false,
    lastMoveWasCheck: false,
    hasQueens: true,
  };

  const weakMs = calculateAdaptiveBotThinkMs({ ...base, playerMoveQuality: 'weak' }, 0.5);
  const neutralMs = calculateAdaptiveBotThinkMs({ ...base, playerMoveQuality: 'neutral' }, 0.5);
  const goodMs = calculateAdaptiveBotThinkMs({ ...base, playerMoveQuality: 'good' }, 0.5);
  const strongMs = calculateAdaptiveBotThinkMs({ ...base, playerMoveQuality: 'strong' }, 0.5);

  assert.ok(weakMs < neutralMs, `expected weak (${weakMs}) < neutral (${neutralMs})`);
  assert.ok(neutralMs < goodMs, `expected neutral (${neutralMs}) < good (${goodMs})`);
  assert.ok(goodMs < strongMs, `expected good (${goodMs}) < strong (${strongMs})`);
});

test('calculateAdaptiveBotThinkMs respects forced moves, bullet pacing, and low clock safety', () => {
  const forcedMs = calculateAdaptiveBotThinkMs(
    {
      ply: 20,
      timeControl: '10+0',
      botClockMs: 500_000,
      legalMovesCount: 1,
      inCheck: true,
      lastMoveWasCapture: true,
      lastMoveWasCheck: true,
      hasQueens: true,
      playerMoveQuality: 'strong',
    },
    0.5
  );
  assert.ok(forcedMs <= 700, `forced move should be fast, got ${forcedMs}`);

  const lowClockMs = calculateAdaptiveBotThinkMs(
    {
      ply: 30,
      timeControl: '1+0',
      botClockMs: 3_000,
      legalMovesCount: 30,
      inCheck: false,
      lastMoveWasCapture: true,
      lastMoveWasCheck: false,
      hasQueens: true,
      playerMoveQuality: 'strong',
    },
    0.9
  );
  assert.ok(lowClockMs <= 450, `low clock safety should cap delay, got ${lowClockMs}`);
});

test('classifyPlayerMoveQualityFromEpLoss maps EP loss accurately', () => {
  assert.equal(classifyPlayerMoveQualityFromEpLoss(0.005, false), 'strong');
  assert.equal(classifyPlayerMoveQualityFromEpLoss(0.025, true), 'strong');
  assert.equal(classifyPlayerMoveQualityFromEpLoss(0.03, false), 'good');
  assert.equal(classifyPlayerMoveQualityFromEpLoss(0.07, false), 'neutral');
  assert.equal(classifyPlayerMoveQualityFromEpLoss(0.18, false), 'weak');
});

test('classifyMove promotes non-forced checkmate finishes to great highlights', () => {
  const scholar = parsePgnGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#');
  const mateMove = scholar.moves[scholar.moves.length - 1];
  assert.equal(mateMove.san, 'Qxf7#');
  assert.ok(mateMove.legalMovesCount > 1);

  const evalBefore: PositionEvaluation = {
    fen: mateMove.fenBefore,
    depth: 15,
    sideToMove: 'w',
    bestMoveUci: mateMove.uci,
    score: { cp: null, mate: 1 },
    whiteEp: 1,
    lines: [
      {
        multipv: 1,
        depth: 15,
        score: { cp: null, mate: 1 },
        whiteEp: 1,
        uciMoves: [mateMove.uci],
        sanMoves: ['Qxf7#'],
      },
      {
        multipv: 2,
        depth: 15,
        score: { cp: 150, mate: null },
        whiteEp: 0.65,
        uciMoves: ['c4f7'],
        sanMoves: ['Bxf7+'],
      },
    ],
  };

  const evalAfter: PositionEvaluation = {
    fen: mateMove.fenAfter,
    depth: 15,
    sideToMove: 'b',
    bestMoveUci: null,
    score: { cp: null, mate: 0 },
    whiteEp: 1,
    lines: [],
  };

  const res = classifyMove({
    move: mateMove,
    evalBefore,
    evalAfter,
    inOpeningBook: false,
    isSacrificeOverride: false,
  });

  assert.equal(res.category, 'great');
});

import {
  buildLineReplaySteps,
  detectMovePhase,
  estimateGamePerformanceElo,
  generateCoachInsight,
} from './coachInsights';
import { buildGameSummary } from './summary';

test('detectMovePhase and buildGameSummary compute opening/middlegame/endgame and Performance Elo', () => {
  const openingPhase = detectMovePhase({
    fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
    moveNumber: 1,
    openingName: 'Königsbauernspiel',
  });
  assert.equal(openingPhase, 'opening');

  const endgamePhase = detectMovePhase({
    fenBefore: '4k3/8/4p3/8/4P3/8/4R3/4K3 w - - 0 38',
    moveNumber: 38,
  });
  assert.equal(endgamePhase, 'endgame');

  const highElo = estimateGamePerformanceElo({
    accuracy: 95.4,
    evaluatedMoveCount: 24,
    blunders: 0,
    mistakes: 0,
    brilliantOrGreat: 2,
  });
  const lowElo = estimateGamePerformanceElo({
    accuracy: 58.2,
    evaluatedMoveCount: 24,
    blunders: 3,
    mistakes: 2,
    brilliantOrGreat: 0,
  });
  assert.ok(highElo >= 2200, `expected high Elo >= 2200, got ${highElo}`);
  assert.ok(lowElo <= 950, `expected low Elo <= 950, got ${lowElo}`);

  const sampleParsed = parsePgnGame('1. e4 e5 2. Nf3 Nc6');
  const mockAnalyzed: AnalyzedMove[] = sampleParsed.moves.map((m) => ({
    ...m,
    evalBefore: {
      fen: m.fenBefore,
      depth: 15,
      sideToMove: m.color,
      lines: [],
      bestMoveUci: m.uci,
      score: { cp: 20, mate: null },
      whiteEp: 0.52,
    },
    evalAfter: {
      fen: m.fenAfter,
      depth: 15,
      sideToMove: m.color === 'w' ? 'b' : 'w',
      lines: [],
      bestMoveUci: null,
      score: { cp: 20, mate: null },
      whiteEp: 0.52,
    },
    whiteEpBefore: 0.52,
    whiteEpAfter: 0.52,
    epLoss: 0.005,
    cpDeltaForMover: 0,
    category: 'best',
    bestMoveUci: m.uci,
    bestMoveSan: m.san,
    topLines: [],
  }));
  const summary = buildGameSummary(mockAnalyzed, { WhiteElo: '1500', BlackElo: '1500' });
  assert.ok(summary.white.estimatedElo >= 1000);
  assert.equal(summary.white.phases.opening.moveCount, 2);
  assert.equal(summary.white.phases.endgame.accuracy, null);
});

test('buildLineReplaySteps expands legal PV steps and generateCoachInsight explains tactics', () => {
  const startFen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  const steps = buildLineReplaySteps(startFen, {
    multipv: 1,
    depth: 15,
    score: { cp: 0, mate: null },
    whiteEp: 0.5,
    uciMoves: ['e7e5', 'g1f3', 'b8c6'],
    sanMoves: ['e5', 'Nf3', 'Nc6'],
  });
  assert.equal(steps.length, 3);
  assert.deepEqual(steps.map((s) => s.san), ['e5', 'Nf3', 'Nc6']);

  // Missed forced mate insight
  const matePos = parsePgnGame('1. f3 e5 2. g4 Nc6 3. d3 Qh4#');
  const blunderMove: AnalyzedMove = {
    ...matePos.moves[2],
    evalBefore: {
      fen: matePos.moves[2].fenBefore,
      depth: 15,
      sideToMove: 'w',
      lines: [],
      bestMoveUci: 'd2d4',
      score: { cp: -100, mate: null },
      whiteEp: 0.4,
    },
    evalAfter: {
      fen: matePos.moves[2].fenAfter,
      depth: 15,
      sideToMove: 'b',
      lines: [],
      bestMoveUci: 'd8h4',
      score: { cp: null, mate: -1 },
      whiteEp: 0,
    },
    whiteEpBefore: 0.4,
    whiteEpAfter: 0,
    epLoss: 0.4,
    cpDeltaForMover: null,
    category: 'blunder',
    bestMoveUci: 'd2d4',
    bestMoveSan: 'd4',
    topLines: [],
  };
  const insight = generateCoachInsight(blunderMove);
  assert.ok(insight.headline.includes('Mattnetz'));
  assert.ok(insight.explanation.includes('d4'));
});

import {
  buildNullMoveThreatFen,
  detectTacticalThreats,
  interpretEngineThreat,
} from './threats';
import {
  getGameTheoryStatus,
  getOpeningExplorerData,
} from './openingExplorer';
import { Chess } from 'chess.js';

test('threats detects mate-in-1 and undefended piece threats while returning null when in check', () => {
  // Scholar's mate setup: Black just played Nc6 after Qh5, now it's White's turn?
  // Wait: suppose White played Qh5 and Bc4, and Black played ...g6?? No, suppose Black is to move after 1. e4 e5 2. Bc4 Nc6 3. Qh5 -> Black is to move, White threatens Qxf7#
  const afterQh5 = new Chess();
  afterQh5.move('e4');
  afterQh5.move('e5');
  afterQh5.move('Bc4');
  afterQh5.move('Nc6');
  afterQh5.move('Qh5');
  const threat = detectTacticalThreats(afterQh5.fen());
  assert.ok(threat);
  assert.equal(threat.uci, 'h5f7');
  assert.equal(threat.severity, 'mate');

  // When side to move is in check, null-move FEN must return null
  const inCheck = new Chess('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR w KQkq - 0 1');
  void inCheck;
  const checkPos = new Chess();
  checkPos.move('e4');
  checkPos.move('f6');
  checkPos.move('Qh5+');
  assert.equal(buildNullMoveThreatFen(checkPos.fen()), null);
  assert.equal(detectTacticalThreats(checkPos.fen()), null);

  // Starting position has no immediate red threat
  assert.equal(detectTacticalThreats(new Chess().fen()), null);

  // Engine mate threat interpretation
  const engineThreat = interpretEngineThreat(afterQh5.fen(), {
    fen: buildNullMoveThreatFen(afterQh5.fen())!,
    depth: 9,
    sideToMove: 'w',
    lines: [],
    bestMoveUci: 'h5f7',
    score: { cp: null, mate: 1 },
    whiteEp: 1,
  });
  assert.ok(engineThreat);
  assert.equal(engineThreat.uci, 'h5f7');
  assert.equal(engineThreat.severity, 'mate');
});

test('openingExplorer returns WDL book moves, supports transpositions, and tracks theory departure', () => {
  const startExplorer = getOpeningExplorerData(new Chess().fen());
  assert.equal(startExplorer.inBook, true);
  assert.ok(startExplorer.moves.length >= 4);
  assert.equal(startExplorer.moves[0].san, 'e4');
  for (const m of startExplorer.moves) {
    assert.equal(m.whiteWinPct + m.drawPct + m.blackWinPct, 100);
  }

  // Italian Game transposition (1. e4 e5 2. Bc4 Nc6 3. Nf3 == 1. e4 e5 2. Nf3 Nc6 3. Bc4)
  const transposed = new Chess();
  transposed.move('e4');
  transposed.move('e5');
  transposed.move('Bc4');
  transposed.move('Nc6');
  transposed.move('Nf3');
  const italianExplorer = getOpeningExplorerData(transposed.fen());
  assert.equal(italianExplorer.inBook, true);
  assert.ok(italianExplorer.currentOpening?.name.includes('Italienisch'));

  // Theory departure tracking
  const parsed = parsePgnGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 h6');
  const theory = getGameTheoryStatus(parsed.moves, 5);
  assert.equal(theory.inTheoryAtCurrentPly, false);
  assert.equal(theory.lastBookPly, 4);
  assert.equal(theory.departurePly, 5);
  assert.ok(theory.departureMoveLabel?.includes('h6'));
});

import { getMaterialCaptureState } from './material';
import { expectedWdlPercentages } from './expectedPoints';
import {
  formatClockSeconds,
  formatMoveTimeSpent,
  parseClockTokenToSeconds,
} from './pgnParser';
import { exportGamePgn } from '../game/chessRules';

test('getMaterialCaptureState orders captured pieces Q-R-B-N-P and computes +N advantage', () => {
  const startState = getMaterialCaptureState(new Chess().fen());
  assert.deepEqual(startState.capturedByWhite, []);
  assert.deepEqual(startState.capturedByBlack, []);
  assert.equal(startState.advantage.color, null);
  assert.equal(startState.advantage.points, 0);

  // White lost Queen & Pawn (missing 10 pts); Black lost Queen & Knight (missing 12 pts) -> White leads by +2
  const fen = 'r1bk1bnr/pppppppp/8/8/8/8/PPPPPPP1/RNB1KBNR w KQ - 0 1';
  const mat = getMaterialCaptureState(fen);
  assert.deepEqual(mat.capturedByWhite, ['q', 'n']);
  assert.deepEqual(mat.capturedByBlack, ['q', 'p']);
  assert.equal(mat.advantage.color, 'w');
  assert.equal(mat.advantage.points, 2);
});

test('expectedWdlPercentages always sums to 100 across equal, winning, and mate scores', () => {
  const equal = expectedWdlPercentages({ cp: 0, mate: null }, 'w');
  assert.equal(equal.whiteWinPct + equal.drawPct + equal.blackWinPct, 100);
  assert.ok(equal.drawPct >= 35);

  const whiteEdge = expectedWdlPercentages({ cp: 320, mate: null }, 'w');
  assert.equal(whiteEdge.whiteWinPct + whiteEdge.drawPct + whiteEdge.blackWinPct, 100);
  assert.ok(whiteEdge.whiteWinPct > whiteEdge.blackWinPct);

  const mateForWhite = expectedWdlPercentages({ cp: null, mate: 2 }, 'w');
  assert.deepEqual(mateForWhite, { whiteWinPct: 100, drawPct: 0, blackWinPct: 0 });

  const checkmatedWhite = expectedWdlPercentages({ cp: null, mate: 0 }, 'w');
  assert.deepEqual(checkmatedWhite, { whiteWinPct: 0, drawPct: 0, blackWinPct: 100 });
});

test('parsePgnGame parses {[%clk ...]} tokens, calculates spent time with increment, and summarizes time stats', () => {
  assert.equal(parseClockTokenToSeconds('0:09:42.5'), 582.5);
  assert.equal(formatClockSeconds(582), '09:42');
  assert.equal(formatClockSeconds(8.4), '0:08,4');
  assert.equal(formatMoveTimeSpent(4.3), '4,3s');
  assert.equal(formatMoveTimeSpent(75), '1m 15s');

  const pgn = `[Event "Test Clock"]
[TimeControl "600+2"]

1. e4 {[%clk 0:09:57]} e5 {[%clk 0:09:50]} 2. Nf3 {[%clk 0:09:39]} Nc6 {[%clk 0:09:44]}`;
  const parsed = parsePgnGame(pgn);
  assert.equal(parsed.hasClockData, true);
  // White ply 0: 600 + 2 - 597 = 5s; White ply 2: 597 + 2 - 579 = 20s
  assert.equal(parsed.moves[0].clockSeconds, 597);
  assert.equal(parsed.moves[0].timeSpentSeconds, 5);
  assert.equal(parsed.moves[1].timeSpentSeconds, 12);
  assert.equal(parsed.moves[2].timeSpentSeconds, 20);
  // Black ply 3: 590 + 2 - 584 = 8s
  assert.equal(parsed.moves[3].timeSpentSeconds, 8);

  const mockAnalyzed: AnalyzedMove[] = parsed.moves.map((m) => ({
    ...m,
    evalBefore: {
      fen: m.fenBefore,
      depth: 15,
      sideToMove: m.color,
      lines: [],
      bestMoveUci: m.uci,
      score: { cp: 15, mate: null },
      whiteEp: 0.52,
    },
    evalAfter: {
      fen: m.fenAfter,
      depth: 15,
      sideToMove: m.color === 'w' ? 'b' : 'w',
      lines: [],
      bestMoveUci: null,
      score: { cp: 15, mate: null },
      whiteEp: 0.52,
    },
    whiteEpBefore: 0.52,
    whiteEpAfter: 0.52,
    epLoss: 0.004,
    cpDeltaForMover: 0,
    category: 'best',
    bestMoveUci: m.uci,
    bestMoveSan: m.san,
    topLines: [],
  }));

  const summary = buildGameSummary(mockAnalyzed);
  assert.equal(summary.hasClockData, true);
  assert.equal(summary.white.timeStats.avgSeconds, 12.5);
  assert.equal(summary.white.timeStats.maxSeconds, 20);
  assert.equal(summary.white.timeStats.maxMoveLabel, '2. Nf3');

  // Round-trip exportGamePgn with clock timestamps
  const game = new Chess();
  game.move('e4');
  game.move('e5');
  const exported = exportGamePgn(game, 'Ich', 'Bot', null, 'Test', {
    moveClockSeconds: [596, 591],
    timeControlHeader: '600+0',
  });
  const reparsed = parsePgnGame(exported);
  assert.equal(reparsed.hasClockData, true);
  assert.equal(reparsed.moves[0].clockSeconds, 596);
  assert.equal(reparsed.moves[1].clockSeconds, 591);
});

test('generateCoachInsight detects pins, highlights board squares, and applies persona flavor', () => {
  // 1. e4 e5 2. Nf3 Nc6 3. d4 d6 4. Bb5 pins Nc6 to the Black King on e8
  const pgn = '1. e4 e5 2. Nf3 Nc6 3. d4 d6 4. Bb5';
  const parsed = parsePgnGame(pgn);
  const pinMove = parsed.moves[parsed.moves.length - 1];
  assert.equal(pinMove.san, 'Bb5');

  const analyzedPin: AnalyzedMove = {
    ...pinMove,
    evalBefore: {
      fen: pinMove.fenBefore,
      depth: 15,
      sideToMove: 'w',
      lines: [],
      bestMoveUci: pinMove.uci,
      score: { cp: 35, mate: null },
      whiteEp: 0.53,
    },
    evalAfter: {
      fen: pinMove.fenAfter,
      depth: 15,
      sideToMove: 'b',
      lines: [],
      bestMoveUci: null,
      score: { cp: 35, mate: null },
      whiteEp: 0.53,
    },
    whiteEpBefore: 0.53,
    whiteEpAfter: 0.53,
    epLoss: 0.002,
    cpDeltaForMover: 0,
    category: 'best',
    bestMoveUci: pinMove.uci,
    bestMoveSan: pinMove.san,
    topLines: [],
  };

  const classicInsight = generateCoachInsight(analyzedPin, 'classic');
  assert.equal(classicInsight.tag, 'Fesselung');
  assert.ok(classicInsight.headline.includes('c6'));
  assert.deepEqual(classicInsight.highlightSquares, ['b5', 'c6']);

  const professorInsight = generateCoachInsight(analyzedPin, 'professor');
  assert.ok(professorInsight.explanation.includes('Strukturell'));
});




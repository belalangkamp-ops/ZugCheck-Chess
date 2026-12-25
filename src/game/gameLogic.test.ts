import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  getBotStrengthConfig,
  parseBotElo,
  pickSuboptimalMoveIndex,
  sanitizeIntegerEloInput,
} from '../engine/botConfig';
import {
  countMovesFromPgn,
  detectGameOutcome,
  exportGamePgn,
  formatClockMs,
  isGameLiveAndFresh,
  needsPromotion,
} from './chessRules';

test('sanitizeIntegerEloInput strips decimals, spaces, and letters', () => {
  assert.equal(sanitizeIntegerEloInput('1250.5'), '12505');
  assert.equal(sanitizeIntegerEloInput('abc850!'), '850');
  assert.equal(sanitizeIntegerEloInput('-400'), '400');
});

test('parseBotElo accepts only valid integers in [100, 3190]', () => {
  assert.equal(parseBotElo('400').value, 400);
  assert.equal(parseBotElo('850').value, 850);
  assert.equal(parseBotElo('1600').value, 1600);
  assert.equal(parseBotElo('3190').value, 3190);

  assert.equal(parseBotElo('850.5').value, null);
  assert.equal(parseBotElo('850,5').value, null);
  assert.equal(parseBotElo('50').value, null);
  assert.equal(parseBotElo('3500').value, null);
  assert.equal(parseBotElo('').value, null);
});

test('getBotStrengthConfig uses UCI_LimitStrength >= 1320 and Skill Level + MultiPV 5 < 1320', () => {
  const beginner = getBotStrengthConfig(400);
  assert.equal(beginner.mode, 'skill_level');
  assert.equal(beginner.uciLimitStrength, false);
  assert.equal(beginner.multiPv, 5);
  assert.ok(beginner.depth >= 1 && beginner.depth <= 6);
  assert.ok(beginner.skillLevel >= 0 && beginner.skillLevel <= 10);

  const intermediate = getBotStrengthConfig(1320);
  assert.equal(intermediate.mode, 'uci_elo');
  assert.equal(intermediate.uciLimitStrength, true);
  assert.equal(intermediate.uciElo, 1320);
  assert.equal(intermediate.multiPv, 1);

  const strong = getBotStrengthConfig(2400);
  assert.equal(strong.mode, 'uci_elo');
  assert.equal(strong.uciElo, 2400);
  assert.equal(strong.uciLimitStrength, true);
});

test('pickSuboptimalMoveIndex selects weighted candidate deterministically', () => {
  const weights = [0.1, 0.2, 0.7];
  assert.equal(pickSuboptimalMoveIndex(3, weights, 0.05), 0);
  assert.equal(pickSuboptimalMoveIndex(3, weights, 0.25), 1);
  assert.equal(pickSuboptimalMoveIndex(3, weights, 0.90), 2);
  assert.equal(pickSuboptimalMoveIndex(1, weights, 0.99), 0);
});

test('detectGameOutcome identifies checkmate and stalemate', () => {
  const mate = new Chess();
  mate.move('f3');
  mate.move('e5');
  mate.move('g4');
  mate.move('Qh4#');
  const mateOutcome = detectGameOutcome(mate);
  assert.ok(mateOutcome);
  assert.equal(mateOutcome.winner, 'b');
  assert.equal(mateOutcome.reason, 'Schachmatt');

  const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const staleOutcome = detectGameOutcome(stalemate);
  assert.ok(staleOutcome);
  assert.equal(staleOutcome.winner, 'draw');
  assert.equal(staleOutcome.reason, 'Patt');
});

test('needsPromotion detects pawn advancing to last rank', () => {
  const chess = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(needsPromotion(chess, 'a7', 'a8'), true);
  assert.equal(needsPromotion(chess, 'e1', 'e2'), false);
});

test('isGameLiveAndFresh excludes stale inactive games', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  assert.equal(isGameLiveAndFresh('active', '2026-12-19T11:58:00Z', now), true);
  assert.equal(isGameLiveAndFresh('active', '2026-12-19T11:45:00Z', now), false);
  assert.equal(isGameLiveAndFresh('finished', '2026-12-19T11:59:30Z', now), false);
});

test('formatClockMs, countMovesFromPgn, and exportGamePgn work accurately', () => {
  assert.equal(formatClockMs(null), '∞');
  assert.equal(formatClockMs(180_000), '3:00');
  assert.equal(formatClockMs(65_000), '1:05');

  const c = new Chess();
  c.move('e4');
  c.move('e5');
  c.move('Nf3');
  const pgn = exportGamePgn(c, 'Alice', 'Bob', null);
  assert.equal(countMovesFromPgn(pgn), 2);
  assert.ok(pgn.includes('[White "Alice"]'));
  assert.ok(pgn.includes('[Black "Bob"]'));
});

import { computePieceSlideTransitions } from './pieceAnimation';
import { getChessMoveSoundType } from '../utils/sound';

test('computePieceSlideTransitions slides knights, captures, castling, and backward steps cleanly', () => {
  const c = new Chess();
  const fen0 = c.fen();
  c.move('e4');
  const fen1 = c.fen();
  c.move('e5');
  const fen2 = c.fen();
  c.move('Nf3');
  const fen3 = c.fen();

  // Forward knight slide g1 -> f3
  const knightSlides = computePieceSlideTransitions(fen2, fen3, { from: 'g1', to: 'f3' });
  assert.equal(knightSlides.length, 1);
  assert.equal(knightSlides[0].from, 'g1');
  assert.equal(knightSlides[0].to, 'f3');
  assert.equal(knightSlides[0].piece.type, 'n');
  assert.equal(knightSlides[0].piece.color, 'w');

  // Backward step in analysis f3 -> g1 (even though lastMove is e7->e5)
  const backSlides = computePieceSlideTransitions(fen3, fen2, { from: 'e7', to: 'e5' });
  assert.equal(backSlides.length, 1);
  assert.equal(backSlides[0].from, 'f3');
  assert.equal(backSlides[0].to, 'g1');
  assert.equal(backSlides[0].piece.type, 'n');

  // Capture slide Nf3xe5
  c.move('Nc6');
  const beforeCapture = c.fen();
  c.move('Nxe5');
  const afterCapture = c.fen();
  const capSlides = computePieceSlideTransitions(beforeCapture, afterCapture, {
    from: 'f3',
    to: 'e5',
  });
  assert.equal(capSlides.length, 1);
  assert.equal(capSlides[0].from, 'f3');
  assert.equal(capSlides[0].to, 'e5');
  assert.equal(capSlides[0].capturedPiece?.type, 'p');

  // Multi-ply jump skips sliding animation
  assert.deepEqual(computePieceSlideTransitions(fen0, fen3, { from: 'g1', to: 'f3' }), []);

  // Castling slides BOTH King and Rook
  const castleGame = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const beforeCastle = castleGame.fen();
  castleGame.move('O-O');
  const afterCastle = castleGame.fen();
  const castleSlides = computePieceSlideTransitions(beforeCastle, afterCastle, {
    from: 'e1',
    to: 'g1',
  });
  assert.equal(castleSlides.length, 2);
  assert.deepEqual(
    castleSlides.map((s) => `${s.piece.type}:${s.from}->${s.to}`),
    ['k:e1->g1', 'r:h1->f1']
  );
});

test('getChessMoveSoundType classifies move, capture, castle, and check accurately', () => {
  assert.equal(getChessMoveSoundType({ san: 'Nf3', flags: 'n' }), 'move');
  assert.equal(getChessMoveSoundType({ san: 'Nxe5', flags: 'c', captured: 'p' }), 'capture');
  assert.equal(getChessMoveSoundType({ san: 'O-O', flags: 'k' }), 'castle');
  assert.equal(getChessMoveSoundType({ san: 'Qxe4+', flags: 'c', captured: 'p' }), 'check');
  assert.equal(getChessMoveSoundType({ san: 'Nf3#', flags: 'n' }), 'check');
});

import { parsePgnGame } from '../analysis/pgnParser';

test('exportGamePgn preserves custom SetUp/FEN starting position for practice games', () => {
  const customFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
  const chess = new Chess(customFen);
  chess.header('SetUp', '1');
  chess.header('FEN', customFen);
  chess.move('Bc5');
  chess.move('c3');

  const pgn = exportGamePgn(chess, 'Du', 'Stockfish (1200)', null, 'Übungspartie');
  assert.ok(pgn.includes('[SetUp "1"]'));
  assert.ok(pgn.includes('[FEN "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3"]'));

  const reparsed = parsePgnGame(pgn);
  assert.equal(reparsed.initialFen, customFen);
  assert.equal(reparsed.moves.length, 2);
  assert.equal(reparsed.moves[0].san, 'Bc5');
});

import {
  calculateEloUpdate,
  calculateExpectedScore,
  computeNextProfileStats,
  getEloKFactor,
  outcomeToEloScore,
} from './elo';

test('elo helpers compute expected scores, adaptive K-factors, and clamped rating updates', () => {
  assert.equal(calculateExpectedScore(1200, 1200), 0.5);
  assert.ok(calculateExpectedScore(1400, 1200) > 0.7);
  assert.equal(getEloKFactor(0), 40);
  assert.equal(getEloKFactor(15), 32);
  assert.equal(getEloKFactor(45), 20);

  assert.equal(outcomeToEloScore('w', 'w'), 1);
  assert.equal(outcomeToEloScore('b', 'w'), 0);
  assert.equal(outcomeToEloScore('draw', 'b'), 0.5);

  const winVsEqual = calculateEloUpdate({
    currentElo: 1200,
    opponentElo: 1200,
    gamesPlayed: 0,
    outcomeScore: 1,
  });
  assert.equal(winVsEqual.newElo, 1220);
  assert.equal(winVsEqual.delta, 20);

  const next = computeNextProfileStats(
    { elo: 1200, games_played: 0, wins: 0, losses: 0, draws: 0 },
    1600,
    1
  );
  assert.ok(next.patch.elo > 1230);
  assert.equal(next.patch.games_played, 1);
  assert.equal(next.patch.wins, 1);
  assert.equal(next.patch.losses, 0);
  assert.equal(next.patch.draws, 0);
});




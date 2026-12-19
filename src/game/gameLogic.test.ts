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

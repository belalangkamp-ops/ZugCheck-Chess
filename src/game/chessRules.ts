import { Chess } from 'chess.js';
import type { TimeControlId } from '../lib/supabase';

export interface TimeControlPreset {
  id: TimeControlId;
  label: string;
  initialMs: number | null;
  incrementMs: number;
}

export const TIME_CONTROLS: TimeControlPreset[] = [
  { id: '1+0', label: '1+0', initialMs: 60_000, incrementMs: 0 },
  { id: '3+2', label: '3+2', initialMs: 180_000, incrementMs: 2_000 },
  { id: '10+0', label: '10+0', initialMs: 600_000, incrementMs: 0 },
  { id: 'none', label: 'Ohne Uhr', initialMs: null, incrementMs: 0 },
];

export function getTimeControl(id: TimeControlId): TimeControlPreset {
  return TIME_CONTROLS.find((t) => t.id === id) ?? TIME_CONTROLS[2];
}

export function formatClockMs(ms: number | null): string {
  if (ms === null) return '∞';
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (clamped < 10_000) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `${minutes}:${String(Math.floor((clamped % 60_000) / 1000)).padStart(2, '0')},${tenths}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export interface GameOutcome {
  result: '1-0' | '0-1' | '1/2-1/2';
  winner: 'w' | 'b' | 'draw';
  reason: string;
}

/**
 * Inspects a chess.js instance and returns the structured outcome if the game ended.
 * Covers checkmate, stalemate, 50-move rule, threefold repetition, and insufficient material.
 */
export function detectGameOutcome(chess: Chess): GameOutcome | null {
  if (!chess.isGameOver()) {
    return null;
  }
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    return {
      result: winner === 'w' ? '1-0' : '0-1',
      winner,
      reason: 'Schachmatt',
    };
  }
  if (chess.isStalemate()) {
    return { result: '1/2-1/2', winner: 'draw', reason: 'Patt' };
  }
  if (chess.isThreefoldRepetition()) {
    return {
      result: '1/2-1/2',
      winner: 'draw',
      reason: 'Dreifach-Wiederholung',
    };
  }
  if (chess.isInsufficientMaterial()) {
    return {
      result: '1/2-1/2',
      winner: 'draw',
      reason: 'Unzureichendes Material',
    };
  }
  // 50-move rule (halfmove clock >= 100)
  return {
    result: '1/2-1/2',
    winner: 'draw',
    reason: '50-Züge-Regel',
  };
}

/**
 * Live spectator games with no move activity for 5 minutes are excluded from "live".
 */
export const LIVE_GAME_MAX_IDLE_MS = 5 * 60 * 1000;

export function isGameLiveAndFresh(
  status: string,
  lastMoveAtIso: string,
  nowMs: number = Date.now(),
  maxIdleMs: number = LIVE_GAME_MAX_IDLE_MS
): boolean {
  if (status !== 'active') return false;
  const lastMoveMs = Date.parse(lastMoveAtIso);
  if (!Number.isFinite(lastMoveMs)) return false;
  return nowMs - lastMoveMs <= maxIdleMs;
}

/**
 * Returns full-move count (e.g. 14 for "14. e4 e5") from a PGN string.
 */
export function countMovesFromPgn(pgn: string): number {
  if (!pgn || !pgn.trim()) return 0;
  try {
    const chess = new Chess();
    chess.loadPgn(pgn, { strict: false });
    const plies = chess.history().length;
    return Math.ceil(plies / 2);
  } catch {
    return 0;
  }
}

/**
 * Checks whether moving `from` -> `to` requires a pawn promotion popup.
 */
export function needsPromotion(chess: Chess, from: string, to: string): boolean {
  const moves = chess.moves({ square: from as never, verbose: true });
  return moves.some((m) => m.to === to && Boolean(m.promotion));
}

function formatPgnClockSeconds(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped - Math.floor(clamped)) * 10);
  const base = `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return tenths > 0 && clamped < 60 ? `${base}.${tenths}` : base;
}

/**
 * Exports clean PGN with player names, optional custom starting FEN, optional {[%clk ...]} timestamps,
 * and result header ready for ChessAnalysis.
 */
export function exportGamePgn(
  chess: Chess,
  whiteName: string,
  blackName: string,
  outcome: GameOutcome | null,
  event = 'ZugCheck-Chess Partie',
  options?: {
    moveClockSeconds?: Array<number | null>;
    timeControlHeader?: string;
  }
): string {
  const originalHeaders = chess.header();
  const hasCustomStart = originalHeaders.SetUp === '1' && Boolean(originalHeaders.FEN);
  const clone = hasCustomStart && originalHeaders.FEN
    ? new Chess(originalHeaders.FEN)
    : new Chess();

  const rawMoves = chess.history();
  rawMoves.forEach((san, idx) => {
    clone.move(san);
    const clk = options?.moveClockSeconds?.[idx];
    if (typeof clk === 'number' && Number.isFinite(clk)) {
      clone.setComment(`[%clk ${formatPgnClockSeconds(clk)}]`);
    }
  });
  clone.header('Event', event);
  clone.header('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
  clone.header('White', whiteName);
  clone.header('Black', blackName);
  if (options?.timeControlHeader) {
    clone.header('TimeControl', options.timeControlHeader);
  }
  clone.header('Result', outcome?.result ?? '*');
  if (hasCustomStart && originalHeaders.FEN) {
    clone.header('SetUp', '1');
    clone.header('FEN', originalHeaders.FEN);
  }
  return clone.pgn();
}

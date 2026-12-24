import { Chess } from 'chess.js';
import type { GameHeaders, ParsedGame, ParsedMove } from '../types/chess';
import { detectGameOpening, lookupOpeningBook } from './openings';

/**
 * Normalizes minor formatting quirks often found in copied PGNs (BOM, smart quotes,
 * Chess.com extra annotations like {[%clk ...]}).
 */
export function normalizePgnText(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .replace(/[“”]/g, '"')
    .replace(/\r\n/g, '\n')
    .trim();
}

/**
 * Parses a PGN clock string like "0:09:42.3", "09:42", or "1:02:05" into seconds.
 */
export function parseClockTokenToSeconds(token: string): number | null {
  const parts = token.trim().split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  const nums = parts.map((p) => Number.parseFloat(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 3) {
    return nums[0] * 3600 + nums[1] * 60 + nums[2];
  }
  return nums[0] * 60 + nums[1];
}

/**
 * Formats seconds as mm:ss (or h:mm:ss) for player clock bars.
 */
export function formatClockSeconds(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '–:––';
  }
  const clamped = Math.max(0, seconds);
  if (clamped < 10) {
    const whole = Math.floor(clamped);
    const tenths = Math.floor((clamped - whole) * 10);
    return `0:${String(whole).padStart(2, '0')},${tenths}`;
  }
  const totalSec = Math.round(clamped);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Formats time spent on a move concisely (e.g. "4,2s", "1m 18s").
 */
export function formatMoveTimeSpent(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '';
  }
  const clamped = Math.max(0, seconds);
  if (clamped < 60) {
    if (clamped < 10) {
      return `${clamped.toFixed(1).replace('.', ',')}s`;
    }
    return `${Math.round(clamped)}s`;
  }
  const mins = Math.floor(clamped / 60);
  const secs = Math.round(clamped % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

/**
 * Parses a PGN TimeControl header ("600+2", "180", "300+0") into { initialSec, incrementSec }.
 */
export function parseTimeControlHeader(
  raw?: string
): { initialSec: number | null; incrementSec: number } {
  if (!raw) return { initialSec: null, incrementSec: 0 };
  const match = raw.trim().match(/^(\d+)(?:\+(\d+))?$/);
  if (!match) return { initialSec: null, incrementSec: 0 };
  const initialSec = Number.parseInt(match[1], 10);
  const incrementSec = match[2] ? Number.parseInt(match[2], 10) : 0;
  return {
    initialSec: Number.isFinite(initialSec) ? initialSec : null,
    incrementSec: Number.isFinite(incrementSec) ? incrementSec : 0,
  };
}

/**
 * Extracts {[%clk ...]} values aligned with main-line half-moves from PGN comments.
 */
function extractMainLineClocks(cleanedPgn: string, plyCount: number): Array<number | undefined> {
  // Strip PGN header tags [Key "Val"] and side variations (...) while keeping {...} comments
  const movetext = cleanedPgn.replace(/^\[[^\]]*\]\s*$/gm, ' ');
  const tokens: string[] = [];
  let inBrace = false;
  let parenDepth = 0;
  let current = '';

  for (let i = 0; i < movetext.length; i++) {
    const ch = movetext[i];
    if (inBrace) {
      current += ch;
      if (ch === '}') {
        inBrace = false;
        if (parenDepth === 0) {
          tokens.push(current);
        }
        current = '';
      }
      continue;
    }
    if (ch === '{') {
      if (current.trim() && parenDepth === 0) {
        tokens.push(current.trim());
      }
      current = '{';
      inBrace = true;
      continue;
    }
    if (ch === '(') {
      if (current.trim() && parenDepth === 0) {
        tokens.push(current.trim());
      }
      current = '';
      parenDepth++;
      continue;
    }
    if (ch === ')') {
      if (parenDepth > 0) parenDepth--;
      current = '';
      continue;
    }
    if (parenDepth > 0) continue;
    if (/\s/.test(ch)) {
      if (current.trim()) {
        tokens.push(current.trim());
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.trim() && parenDepth === 0) {
    tokens.push(current.trim());
  }

  const clocks: Array<number | undefined> = new Array(plyCount).fill(undefined);
  let moveIdx = -1;

  for (const tok of tokens) {
    if (tok.startsWith('{')) {
      if (moveIdx >= 0 && moveIdx < plyCount) {
        const clkMatch = tok.match(/\[%clk\s+([0-9:.]+)\]/);
        if (clkMatch) {
          const sec = parseClockTokenToSeconds(clkMatch[1]);
          if (sec !== null) {
            clocks[moveIdx] = sec;
          }
        }
      }
      continue;
    }
    // Skip move numbers (1., 1...), NAGs ($1), and game results
    if (
      /^\d+\.+$/.test(tok) ||
      /^\$\d+$/.test(tok) ||
      tok === '1-0' ||
      tok === '0-1' ||
      tok === '1/2-1/2' ||
      tok === '*'
    ) {
      continue;
    }
    moveIdx++;
  }

  return clocks;
}

/**
 * Converts a sequence of UCI moves starting from `fen` into human-readable SAN moves.
 */
export function uciMovesToSan(fen: string, uciMoves: string[], maxMoves = 8): string[] {
  const chess = new Chess(fen);
  const san: string[] = [];
  for (let i = 0; i < Math.min(uciMoves.length, maxMoves); i++) {
    const uci = uciMoves[i];
    if (!uci || uci.length < 4) break;
    try {
      const moved = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length >= 5 ? uci[4] : undefined,
      });
      if (!moved) break;
      san.push(moved.san);
    } catch {
      break;
    }
  }
  return san;
}

/**
 * Converts a single UCI move to SAN given a FEN.
 */
export function singleUciToSan(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  const list = uciMovesToSan(fen, [uci], 1);
  return list[0] ?? uci;
}

/**
 * Parses a PGN string into headers, starting FEN, and move-by-move snapshots
 * including optional Chess.com / Lichess {[%clk ...]} remaining & spent time.
 */
export function parsePgnGame(rawPgn: string): ParsedGame {
  const cleaned = normalizePgnText(rawPgn);
  if (!cleaned) {
    throw new Error('Bitte füge zuerst eine gültige PGN-Partie ein.');
  }

  const fullGame = new Chess();
  try {
    fullGame.loadPgn(cleaned, { strict: false });
  } catch {
    throw new Error('Die PGN konnte nicht gelesen werden. Prüfe Zugnotation und Header.');
  }

  const history = fullGame.history({ verbose: true });
  if (history.length === 0) {
    throw new Error('Die PGN enthält keine gültigen Züge.');
  }

  const rawHeaders = fullGame.header();
  const headers: GameHeaders = {
    White: rawHeaders.White || 'Weiß',
    Black: rawHeaders.Black || 'Schwarz',
    WhiteElo: rawHeaders.WhiteElo || undefined,
    BlackElo: rawHeaders.BlackElo || undefined,
    Event: rawHeaders.Event || undefined,
    Site: rawHeaders.Site || undefined,
    Date: rawHeaders.Date || undefined,
    Result: rawHeaders.Result || undefined,
    ECO: rawHeaders.ECO || undefined,
    Opening: rawHeaders.Opening || undefined,
    TimeControl: rawHeaders.TimeControl || undefined,
  };

  const clocks = extractMainLineClocks(cleaned, history.length);
  const { initialSec, incrementSec } = parseTimeControlHeader(headers.TimeControl);
  const prevSideClock: Record<'w' | 'b', number | undefined> = {
    w: initialSec ?? undefined,
    b: initialSec ?? undefined,
  };
  let hasClockData = false;

  // Determine initial FEN (handles custom SetUp/FEN PGNs cleanly)
  const initialFen =
    rawHeaders.SetUp === '1' && rawHeaders.FEN
      ? rawHeaders.FEN
      : new Chess().fen();

  const replay = new Chess(initialFen);
  const isStandardStart =
    initialFen === 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const moves: ParsedMove[] = [];
  const sanSoFar: string[] = [];

  for (let ply = 0; ply < history.length; ply++) {
    const h = history[ply];
    const fenBefore = replay.fen();
    const legalMovesCount = replay.moves().length;

    const executed = replay.move({
      from: h.from,
      to: h.to,
      promotion: h.promotion,
    });
    if (!executed) {
      throw new Error(`Ungültiger Zug in der PGN bei Halbzug ${ply + 1}: ${h.san}`);
    }

    const fenAfter = replay.fen();
    sanSoFar.push(executed.san);

    const book = isStandardStart ? lookupOpeningBook(sanSoFar) : { inBook: false };
    const uci = `${executed.from}${executed.to}${executed.promotion ?? ''}`;

    const clockSeconds = clocks[ply];
    let timeSpentSeconds: number | undefined;
    if (clockSeconds !== undefined) {
      hasClockData = true;
      const prev = prevSideClock[executed.color];
      if (prev !== undefined) {
        // When increment is present, clockAfter = clockBefore - spent + increment
        const spent = Math.max(0, prev + incrementSec - clockSeconds);
        timeSpentSeconds = Math.round(spent * 10) / 10;
      } else {
        timeSpentSeconds = 0;
      }
      prevSideClock[executed.color] = clockSeconds;
    }

    moves.push({
      ply,
      moveNumber: Math.floor(ply / 2) + 1,
      color: executed.color,
      san: executed.san,
      uci,
      from: executed.from,
      to: executed.to,
      promotion: executed.promotion,
      fenBefore,
      fenAfter,
      legalMovesCount,
      captured: executed.captured,
      piece: executed.piece,
      flags: executed.flags,
      openingName: book.inBook ? book.name : undefined,
      clockSeconds,
      timeSpentSeconds,
    });
  }

  const openingName = isStandardStart
    ? detectGameOpening(sanSoFar) ?? headers.Opening
    : headers.Opening;

  return {
    pgn: cleaned,
    headers,
    initialFen,
    moves,
    openingName,
    hasClockData,
  };
}

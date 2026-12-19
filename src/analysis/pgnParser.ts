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
 * Parses a PGN string into headers, starting FEN, and move-by-move snapshots.
 * Throws a clear German error message if the PGN is invalid or empty.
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
  };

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
  };
}

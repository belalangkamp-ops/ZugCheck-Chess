import type { Color, PvLine, ScoreValue } from '../types/chess';

export interface ParsedUciInfo {
  depth?: number;
  multipv: number;
  score?: ScoreValue;
  pv: string[];
  nodes?: number;
  nps?: number;
  timeMs?: number;
}

/**
 * Parse a single Stockfish UCI `info ...` line.
 * Scores reported by Stockfish are from `sideToMove`'s perspective and are
 * normalized here to White's perspective.
 */
export function parseUciInfoLine(
  line: string,
  sideToMove: Color
): ParsedUciInfo | null {
  if (!line.startsWith('info ')) {
    return null;
  }
  const tokens = line.trim().split(/\s+/);
  const pvIdx = tokens.indexOf('pv');
  if (pvIdx === -1) {
    return null;
  }
  // Ignore lowerbound / upperbound intermediate aspiration scores
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) {
    return null;
  }

  let depth: number | undefined;
  let multipv = 1;
  let score: ScoreValue | undefined;
  let nodes: number | undefined;
  let nps: number | undefined;
  let timeMs: number | undefined;

  const flip = sideToMove === 'b' ? -1 : 1;

  for (let i = 1; i < pvIdx; i++) {
    const tok = tokens[i];
    if (tok === 'depth' && tokens[i + 1]) {
      const val = Number.parseInt(tokens[i + 1], 10);
      if (Number.isFinite(val)) depth = val;
      i++;
    } else if (tok === 'multipv' && tokens[i + 1]) {
      const val = Number.parseInt(tokens[i + 1], 10);
      if (Number.isFinite(val) && val >= 1) multipv = val;
      i++;
    } else if (tok === 'score' && tokens[i + 1] && tokens[i + 2]) {
      const kind = tokens[i + 1];
      const raw = Number.parseInt(tokens[i + 2], 10);
      if (Number.isFinite(raw)) {
        if (kind === 'cp') {
          score = { cp: raw * flip, mate: null };
        } else if (kind === 'mate') {
          // If mate === 0, sideToMove is checkmated.
          score = { cp: null, mate: raw === 0 ? 0 : raw * flip };
        }
      }
      i += 2;
    } else if (tok === 'nodes' && tokens[i + 1]) {
      const val = Number.parseInt(tokens[i + 1], 10);
      if (Number.isFinite(val)) nodes = val;
      i++;
    } else if (tok === 'nps' && tokens[i + 1]) {
      const val = Number.parseInt(tokens[i + 1], 10);
      if (Number.isFinite(val)) nps = val;
      i++;
    } else if (tok === 'time' && tokens[i + 1]) {
      const val = Number.parseInt(tokens[i + 1], 10);
      if (Number.isFinite(val)) timeMs = val;
      i++;
    }
  }

  const pv = tokens.slice(pvIdx + 1).filter((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m));
  if (pv.length === 0 || !score) {
    return null;
  }

  return {
    depth,
    multipv,
    score,
    pv,
    nodes,
    nps,
    timeMs,
  };
}

/**
 * Parse a Stockfish `bestmove <uci> [ponder <uci>]` line.
 */
export function parseBestMoveLine(line: string): string | null {
  if (!line.startsWith('bestmove ')) {
    return null;
  }
  const parts = line.trim().split(/\s+/);
  const candidate = parts[1];
  if (!candidate || candidate === '(none)' || candidate === '0000') {
    return null;
  }
  return candidate;
}

/**
 * Build a sorted array of PvLine entries from a multipv map.
 */
export function sortPvLines(linesMap: Map<number, PvLine>): PvLine[] {
  return Array.from(linesMap.values()).sort((a, b) => a.multipv - b.multipv);
}

import type { AnalyzedMove, Color, MoveCategory } from '../types/chess';

export type ReviewColorFilter = 'all' | Color;
export type ReviewFocusMode = 'filtered' | 'all' | 'highlights' | 'mistakes';

export const HIGHLIGHT_CATEGORIES: ReadonlySet<MoveCategory> = new Set([
  'brilliant',
  'great',
  'excellent',
]);

export const MISTAKE_CATEGORIES: ReadonlySet<MoveCategory> = new Set([
  'blunder',
  'miss',
  'mistake',
]);

export const FILTERED_CATEGORIES: ReadonlySet<MoveCategory> = new Set([
  'brilliant',
  'great',
  'excellent',
  'mistake',
  'miss',
  'blunder',
]);

export function matchesReviewColor(
  move: Pick<AnalyzedMove, 'color'>,
  colorFilter: ReviewColorFilter
): boolean {
  return colorFilter === 'all' || move.color === colorFilter;
}

export function isMoveInFocus(
  move: Pick<AnalyzedMove, 'color' | 'category'>,
  colorFilter: ReviewColorFilter,
  focusMode: ReviewFocusMode
): boolean {
  if (!matchesReviewColor(move, colorFilter)) return false;
  if (focusMode === 'filtered') return FILTERED_CATEGORIES.has(move.category);
  if (focusMode === 'highlights') return HIGHLIGHT_CATEGORIES.has(move.category);
  if (focusMode === 'mistakes') return MISTAKE_CATEGORIES.has(move.category);
  return true;
}

/**
 * Returns sorted ply numbers matching the active color filter and focus mode.
 */
export function getFocusedPlies(
  analyzedMoves: AnalyzedMove[],
  colorFilter: ReviewColorFilter,
  focusMode: ReviewFocusMode
): number[] {
  return analyzedMoves
    .filter((m) => isMoveInFocus(m, colorFilter, focusMode))
    .map((m) => m.ply)
    .sort((a, b) => a - b);
}

/**
 * Finds the next focused ply strictly after `currentPly`, or null if none remain.
 */
export function getNextFocusedPly(
  focusedPlies: number[],
  currentPly: number
): number | null {
  for (const ply of focusedPlies) {
    if (ply > currentPly) return ply;
  }
  return null;
}

/**
 * Finds the previous focused ply strictly before `currentPly`, or null if none remain.
 */
export function getPrevFocusedPly(
  focusedPlies: number[],
  currentPly: number
): number | null {
  for (let i = focusedPlies.length - 1; i >= 0; i--) {
    if (focusedPlies[i] < currentPly) return focusedPlies[i];
  }
  return null;
}

/**
 * Short Chess.com-style highlight callout line for special good moves.
 */
export function getHighlightCallout(category: MoveCategory): {
  title: string;
  subtitle: string;
} | null {
  switch (category) {
    case 'brilliant':
      return {
        title: 'Brillanter Zug!',
        subtitle: 'Starkes Opfer mit echtem Vorteil',
      };
    case 'great':
      return {
        title: 'Großartiger Zug!',
        subtitle: 'Der einzige wirklich starke Zug',
      };
    case 'excellent':
      return {
        title: 'Exzellenter Zug!',
        subtitle: 'Nahezu perfekte Engine-Präzision',
      };
    default:
      return null;
  }
}

export interface KeyMomentCallout {
  kind: 'highlight' | 'error';
  title: string;
  subtitle: string;
}

/**
 * Returns a callout for any filtered key moment (both Top-Züge and mistakes/misses).
 */
export function getKeyMomentCallout(category: MoveCategory): KeyMomentCallout | null {
  const highlight = getHighlightCallout(category);
  if (highlight) {
    return { kind: 'highlight', ...highlight };
  }
  switch (category) {
    case 'miss':
      return {
        kind: 'error',
        title: 'Übersehene Chance!',
        subtitle: 'Gegnerischen Fehler nicht bestraft',
      };
    case 'mistake':
      return {
        kind: 'error',
        title: 'Fehler',
        subtitle: 'Deutlicher Verlust an Gewinnchancen',
      };
    case 'blunder':
      return {
        kind: 'error',
        title: 'Schwerer Patzer',
        subtitle: 'Entscheidender Verlust an Vorteil',
      };
    default:
      return null;
  }
}

export function isStrongHighlightCategory(category: MoveCategory | null | undefined): boolean {
  return category !== null && category !== undefined && HIGHLIGHT_CATEGORIES.has(category);
}

export function isFilteredKeyMoveCategory(category: MoveCategory | null | undefined): boolean {
  return category !== null && category !== undefined && FILTERED_CATEGORIES.has(category);
}

/**
 * Adaptive per-ply interval (ms) for fast-forward replay between two moves.
 * Short gaps play at comfortable visual pace (~180ms/ply), longer gaps speed up
 * so transitions stay crisp (~2.2s max).
 */
export function getFastForwardStepDelayMs(stepCount: number): number {
  if (stepCount <= 1) return 0;
  if (stepCount <= 5) return 190;
  if (stepCount <= 12) return 135;
  return Math.max(70, Math.round(2200 / stepCount));
}

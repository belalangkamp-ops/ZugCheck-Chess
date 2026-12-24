import { useMemo } from 'react';

export type BoardArrowColor = 'green' | 'red' | 'orange' | 'cyan';

export interface BoardArrowSpec {
  uci: string;
  color: BoardArrowColor;
}

interface BoardArrowsOverlayProps {
  arrows: BoardArrowSpec[];
  flipped: boolean;
  idPrefix: string;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const ARROW_PALETTE: Record<
  BoardArrowColor,
  { stroke: string; head: string; strokeWidth: number; testId: string }
> = {
  orange: {
    stroke: 'rgba(245, 158, 11, 0.80)',
    head: 'rgba(245, 158, 11, 0.90)',
    strokeWidth: 0.12,
    testId: 'arrow-idea',
  },
  green: {
    stroke: 'rgba(46, 196, 118, 0.82)',
    head: 'rgba(46, 196, 118, 0.92)',
    strokeWidth: 0.14,
    testId: 'arrow-best',
  },
  red: {
    stroke: 'rgba(239, 68, 68, 0.86)',
    head: 'rgba(239, 68, 68, 0.95)',
    strokeWidth: 0.14,
    testId: 'arrow-threat',
  },
  cyan: {
    stroke: 'rgba(34, 211, 238, 0.92)',
    head: 'rgba(34, 211, 238, 0.98)',
    strokeWidth: 0.16,
    testId: 'arrow-preview',
  },
};

function squareToBoardCenter(
  square: string,
  flipped: boolean
): { x: number; y: number } | null {
  if (!square || square.length < 2) return null;
  const fileIdx = FILES.indexOf(square[0]);
  const rankIdx = RANKS.indexOf(square[1]);
  if (fileIdx === -1 || rankIdx === -1) return null;

  const col = flipped ? 7 - fileIdx : fileIdx;
  const row = flipped ? 7 - rankIdx : rankIdx;
  return { x: col + 0.5, y: row + 0.5 };
}

/**
 * Renders color-coded Chess.com-style tactical & best-move arrows cleanly inside an 8x8 SVG overlay:
 * - Green: Best move
 * - Red: Opponent threat ("Drohungen")
 * - Orange: Follow-up idea
 * - Cyan: Hover-to-preview PV move
 */
export function BoardArrowsOverlay({
  arrows,
  flipped,
  idPrefix,
}: BoardArrowsOverlayProps) {
  const rendered = useMemo(() => {
    const byKey = new Map<string, BoardArrowSpec>();
    // Draw order: orange first (underneath), then green, red, cyan preview on top
    const priority: Record<BoardArrowColor, number> = {
      orange: 1,
      green: 2,
      red: 3,
      cyan: 4,
    };

    for (const a of arrows) {
      if (!a.uci || a.uci.length < 4) continue;
      const fromSq = a.uci.slice(0, 2);
      const toSq = a.uci.slice(2, 4);
      if (fromSq === toSq) continue;
      const key = `${fromSq}-${toSq}`;
      const existing = byKey.get(key);
      if (!existing || priority[a.color] > priority[existing.color]) {
        byKey.set(key, a);
      }
    }

    const sorted = Array.from(byKey.values()).sort(
      (a, b) => priority[a.color] - priority[b.color]
    );

    return sorted
      .map((item) => {
        const from = squareToBoardCenter(item.uci.slice(0, 2), flipped);
        const to = squareToBoardCenter(item.uci.slice(2, 4), flipped);
        if (!from || !to) return null;
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const len = Math.hypot(dx, dy) || 1;
        const startOffset = 0.14;
        const shortenEnd = 0.3;
        return {
          ...item,
          x1: from.x + (dx / len) * startOffset,
          y1: from.y + (dy / len) * startOffset,
          x2: to.x - (dx / len) * shortenEnd,
          y2: to.y - (dy / len) * shortenEnd,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [arrows, flipped]);

  if (rendered.length === 0) return null;

  return (
    <svg
      viewBox="0 0 8 8"
      className="pointer-events-none absolute inset-0 z-20 w-full h-full"
      data-testid="board-arrows-overlay"
      aria-hidden="true"
    >
      <defs>
        {(['green', 'red', 'orange', 'cyan'] as const).map((color) => (
          <marker
            key={color}
            id={`${idPrefix}-arrowhead-${color}`}
            markerWidth="3"
            markerHeight="3"
            refX="1.9"
            refY="1.5"
            orient="auto"
          >
            <polygon points="0 0, 3 1.5, 0 3" fill={ARROW_PALETTE[color].head} />
          </marker>
        ))}
      </defs>

      {rendered.map((arrow) => {
        const style = ARROW_PALETTE[arrow.color];
        return (
          <line
            key={`${arrow.color}-${arrow.uci}`}
            data-testid={style.testId}
            data-arrow-uci={arrow.uci}
            x1={arrow.x1}
            y1={arrow.y1}
            x2={arrow.x2}
            y2={arrow.y2}
            stroke={style.stroke}
            strokeWidth={style.strokeWidth}
            strokeLinecap="round"
            markerEnd={`url(#${idPrefix}-arrowhead-${arrow.color})`}
          />
        );
      })}
    </svg>
  );
}

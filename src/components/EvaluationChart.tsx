import { useRef, useState } from 'react';
import { CATEGORY_META, type AnalyzedMove } from '../types/chess';
import { formatScoreCompact } from '../analysis/expectedPoints';

interface EvaluationChartProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

/**
 * Chess.com-style split White/Black Expected-Points evaluation graph.
 * Supports hover tooltip inspection and click/drag scrubbing across moves.
 */
export function EvaluationChart({
  moves,
  currentPly,
  onSelectPly,
}: EvaluationChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  if (moves.length === 0) {
    return (
      <div className="studio-well h-[92px] w-full flex items-center justify-center rounded-xl text-xs text-[#737E94]">
        Bewertungskurve erscheint während der Analyse
      </div>
    );
  }

  const width = 560;
  const height = 92;
  const padY = 4;
  const usableH = height - padY * 2;

  const points = [
    { ply: -1, ep: moves[0]?.whiteEpBefore ?? 0.5, move: null as AnalyzedMove | null },
    ...moves.map((m) => ({ ply: m.ply, ep: m.whiteEpAfter, move: m })),
  ];

  const xForIndex = (idx: number) =>
    points.length <= 1 ? width / 2 : (idx / (points.length - 1)) * width;
  const yForEp = (ep: number) => padY + (1 - Math.max(0, Math.min(1, ep))) * usableH;

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yForEp(pt.ep).toFixed(1)}`)
    .join(' ');

  const midY = yForEp(0.5);
  const whiteAreaPath = `${linePath} L ${xForIndex(points.length - 1).toFixed(1)} ${height} L 0 ${height} Z`;

  const activeIndex = Math.max(0, Math.min(points.length - 1, currentPly + 1));
  const activeX = xForIndex(activeIndex);
  const activeY = yForEp(points[activeIndex]?.ep ?? 0.5);

  const indexFromPointerEvent = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return activeIndex;
    const rect = svg.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return Math.round(relX * (points.length - 1));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setIsDragging(true);
    const idx = indexFromPointerEvent(e.clientX);
    setHoverIdx(idx);
    onSelectPly(points[idx].ply);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const idx = indexFromPointerEvent(e.clientX);
    setHoverIdx(idx);
    if (isDragging) {
      onSelectPly(points[idx].ply);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
  };

  const hoverPoint = hoverIdx !== null ? points[hoverIdx] : null;
  const hoverX = hoverIdx !== null ? xForIndex(hoverIdx) : null;
  const hoverPercentX = hoverIdx !== null ? (hoverIdx / Math.max(1, points.length - 1)) * 100 : 50;
  const hoverMove = hoverPoint?.move ?? null;
  const hoverMeta = hoverMove ? CATEGORY_META[hoverMove.category] : null;
  const hoverScoreLabel = hoverMove
    ? formatScoreCompact(hoverMove.evalAfter.score, hoverMove.evalAfter.sideToMove)
    : moves[0]
    ? formatScoreCompact(moves[0].evalBefore.score, moves[0].evalBefore.sideToMove)
    : '0,0';

  return (
    <div
      className="relative w-full rounded-xl overflow-visible select-none"
      data-testid="eval-chart-container"
    >
      {/* Floating Chess.com-style Hover Tooltip */}
      {hoverPoint && (
        <div
          data-testid="eval-chart-tooltip"
          className="pointer-events-none absolute -top-9 z-30 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0F131D]/95 px-2.5 py-1 text-[11px] shadow-xl backdrop-blur-sm whitespace-nowrap flex items-center gap-2"
          style={{
            left: `${Math.max(14, Math.min(86, hoverPercentX))}%`,
          }}
        >
          <span className="font-mono font-semibold text-[#F4F6FC]">
            {hoverMove
              ? `${hoverMove.moveNumber}.${hoverMove.color === 'b' ? '..' : ''} ${hoverMove.san}`
              : 'Start'}
          </span>
          {hoverMeta && (
            <span className="font-mono font-bold" style={{ color: hoverMeta.color }}>
              {hoverMeta.symbol}
            </span>
          )}
          <span className="font-mono tabular-nums text-cyan-200">{hoverScoreLabel}</span>
          <span className="font-mono tabular-nums text-[#8F99B0]">
            {Math.round(hoverPoint.ep * 100)}%
          </span>
        </div>
      )}

      <div className="w-full rounded-xl overflow-hidden border border-white/12 bg-[#161923]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-[92px] block cursor-ew-resize touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            setIsDragging(false);
            setHoverIdx(null);
          }}
          role="img"
          aria-label="Bewertungskurve der Partie – Klicken oder Ziehen zum Springen"
        >
          {/* Dark Black-advantage background */}
          <rect x="0" y="0" width={width} height={height} fill="#181C26" />

          {/* Crisp White-advantage fill rising from bottom to the eval curve (Chess.com style) */}
          <path d={whiteAreaPath} fill="#EAECEF" fillOpacity="0.92" />

          {/* Subtle midline equilibrium tick */}
          <line
            x1="0"
            y1={midY}
            x2={width}
            y2={midY}
            stroke="rgba(148, 163, 184, 0.45)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {/* Crisp edge contour along the split boundary */}
          <path d={linePath} fill="none" stroke="rgba(15, 23, 42, 0.55)" strokeWidth="1.4" />

          {/* Hover vertical cursor line */}
          {hoverX !== null && (
            <line
              x1={hoverX}
              y1="0"
              x2={hoverX}
              y2={height}
              stroke="#22D3EE"
              strokeWidth="1.25"
              strokeOpacity="0.85"
            />
          )}

          {/* Critical turning points (Brilliant, Great, Miss, Mistake, Blunder) */}
          {moves.map((m, i) => {
            if (
              m.category !== 'blunder' &&
              m.category !== 'mistake' &&
              m.category !== 'miss' &&
              m.category !== 'brilliant' &&
              m.category !== 'great'
            ) {
              return null;
            }
            const cx = xForIndex(i + 1);
            const cy = yForEp(m.whiteEpAfter);
            const color = CATEGORY_META[m.category].color;
            return (
              <circle
                key={m.ply}
                cx={cx}
                cy={cy}
                r="3.1"
                fill={color}
                stroke="#0F131D"
                strokeWidth="0.9"
              />
            );
          })}

          {/* Active ply marker */}
          <line
            x1={activeX}
            y1="0"
            x2={activeX}
            y2={height}
            stroke="#6366F1"
            strokeWidth="1.6"
          />
          <circle
            cx={activeX}
            cy={activeY}
            r="4.2"
            fill="#22D3EE"
            stroke="#0B0D14"
            strokeWidth="1.5"
          />
        </svg>
      </div>
    </div>
  );
}

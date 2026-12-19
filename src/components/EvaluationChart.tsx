import type { AnalyzedMove } from '../types/chess';

interface EvaluationChartProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

/**
 * Interactive Expected-Points evaluation curve over the entire game.
 * Click anywhere on the graph to jump directly to that move.
 */
export function EvaluationChart({
  moves,
  currentPly,
  onSelectPly,
}: EvaluationChartProps) {
  if (moves.length === 0) {
    return (
      <div className="h-[88px] w-full flex items-center justify-center rounded-[4px] border border-[#262B33] bg-[#14171C] text-xs text-[#7E8794]">
        Bewertungskurve erscheint während der Analyse
      </div>
    );
  }

  const width = 560;
  const height = 88;
  const padY = 6;
  const usableH = height - padY * 2;

  // Point 0 is starting position; point i+1 is after move i
  const points = [
    { ply: -1, ep: moves[0]?.whiteEpBefore ?? 0.5 },
    ...moves.map((m) => ({ ply: m.ply, ep: m.whiteEpAfter })),
  ];

  const xForIndex = (idx: number) =>
    points.length <= 1 ? width / 2 : (idx / (points.length - 1)) * width;
  const yForEp = (ep: number) => padY + (1 - Math.max(0, Math.min(1, ep))) * usableH;

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${xForIndex(i).toFixed(1)} ${yForEp(pt.ep).toFixed(1)}`)
    .join(' ');

  const midY = yForEp(0.5);
  const areaPath = `${linePath} L ${xForIndex(points.length - 1).toFixed(1)} ${midY.toFixed(1)} L 0 ${midY.toFixed(1)} Z`;

  const activeIndex = Math.max(0, Math.min(points.length - 1, currentPly + 1));
  const activeX = xForIndex(activeIndex);
  const activeY = yForEp(points[activeIndex]?.ep ?? 0.5);

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (points.length - 1));
    onSelectPly(points[idx].ply);
  };

  return (
    <div className="w-full rounded-[4px] border border-[#262B33] bg-[#14171C] overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-[88px] block cursor-pointer"
        onClick={handleClick}
        role="img"
        aria-label="Bewertungskurve der Partie – Klicken zum Springen"
      >
        {/* Background equilibrium line */}
        <line
          x1="0"
          y1={midY}
          x2={width}
          y2={midY}
          stroke="#2E343E"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {/* Advantage fill */}
        <path d={areaPath} fill="rgba(226, 226, 218, 0.22)" />

        {/* Evaluation line */}
        <path d={linePath} fill="none" stroke="#E6E4DD" strokeWidth="1.8" />

        {/* Highlight critical mistakes / blunders as subtle dots */}
        {moves.map((m, i) => {
          if (m.category !== 'blunder' && m.category !== 'mistake' && m.category !== 'brilliant') {
            return null;
          }
          const cx = xForIndex(i + 1);
          const cy = yForEp(m.whiteEpAfter);
          const color =
            m.category === 'blunder'
              ? '#CA3431'
              : m.category === 'mistake'
              ? '#E58F2A'
              : '#26C2A3';
          return <circle key={m.ply} cx={cx} cy={cy} r="3" fill={color} />;
        })}

        {/* Active ply marker */}
        <line
          x1={activeX}
          y1="0"
          x2={activeX}
          y2={height}
          stroke="#7FA650"
          strokeWidth="1.5"
        />
        <circle
          cx={activeX}
          cy={activeY}
          r="3.8"
          fill="#7FA650"
          stroke="#121417"
          strokeWidth="1.2"
        />
      </svg>
    </div>
  );
}

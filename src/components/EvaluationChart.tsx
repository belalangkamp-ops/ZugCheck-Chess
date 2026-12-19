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
      <div className="studio-well h-[88px] w-full flex items-center justify-center rounded-xl text-xs text-[#737E94]">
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
    <div className="studio-well w-full rounded-xl overflow-hidden">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-[88px] block cursor-pointer"
        onClick={handleClick}
        role="img"
        aria-label="Bewertungskurve der Partie – Klicken zum Springen"
      >
        <defs>
          <linearGradient id="eval-rgb-stroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="50%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#22D3EE" />
          </linearGradient>
          <linearGradient id="eval-rgb-fill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(99, 102, 241, 0.34)" />
            <stop offset="100%" stopColor="rgba(34, 211, 238, 0.05)" />
          </linearGradient>
        </defs>

        {/* Background equilibrium line */}
        <line
          x1="0"
          y1={midY}
          x2={width}
          y2={midY}
          stroke="rgba(255,255,255,0.12)"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {/* Advantage fill */}
        <path d={areaPath} fill="url(#eval-rgb-fill)" />

        {/* Evaluation line */}
        <path d={linePath} fill="none" stroke="url(#eval-rgb-stroke)" strokeWidth="2" />

        {/* Highlight critical mistakes / blunders as subtle dots */}
        {moves.map((m, i) => {
          if (m.category !== 'blunder' && m.category !== 'mistake' && m.category !== 'brilliant') {
            return null;
          }
          const cx = xForIndex(i + 1);
          const cy = yForEp(m.whiteEpAfter);
          const color =
            m.category === 'blunder'
              ? '#F87171'
              : m.category === 'mistake'
              ? '#FBBF24'
              : '#2DD4BF';
          return <circle key={m.ply} cx={cx} cy={cy} r="3" fill={color} />;
        })}

        {/* Active ply marker */}
        <line
          x1={activeX}
          y1="0"
          x2={activeX}
          y2={height}
          stroke="#A78BFA"
          strokeWidth="1.5"
        />
        <circle
          cx={activeX}
          cy={activeY}
          r="4"
          fill="#22D3EE"
          stroke="#0B0D14"
          strokeWidth="1.4"
        />
      </svg>
    </div>
  );
}

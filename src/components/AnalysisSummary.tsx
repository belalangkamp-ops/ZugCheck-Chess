import {
  CATEGORY_META,
  type GameAnalysisSummary,
  type MoveCategory,
} from '../types/chess';

interface AnalysisSummaryProps {
  summary: GameAnalysisSummary | null;
  whiteName: string;
  blackName: string;
}

const DISPLAY_ORDER: MoveCategory[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

/**
 * Compact game review breakdown showing accuracy % and category counts per side.
 */
export function AnalysisSummary({
  summary,
  whiteName,
  blackName,
}: AnalysisSummaryProps) {
  if (!summary) {
    return null;
  }

  return (
    <div className="rounded-[4px] border border-[#262B33] bg-[#181B20] overflow-hidden">
      {/* Header row with accuracy scores */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-3 border-b border-[#262B33]">
        <div className="min-w-0">
          <div className="text-xs text-[#8B94A3] truncate">{whiteName}</div>
          <div className="font-mono text-2xl font-semibold text-[#F0F3F7] leading-tight mt-0.5">
            {summary.white.accuracy.toFixed(1).replace('.', ',')}%
          </div>
        </div>
        <div className="text-xs text-[#6E7785] px-2">Genauigkeit</div>
        <div className="min-w-0 text-right">
          <div className="text-xs text-[#8B94A3] truncate">{blackName}</div>
          <div className="font-mono text-2xl font-semibold text-[#F0F3F7] leading-tight mt-0.5">
            {summary.black.accuracy.toFixed(1).replace('.', ',')}%
          </div>
        </div>
      </div>

      {/* Category matrix */}
      <div className="px-4 py-2 divide-y divide-[#20252C]">
        {DISPLAY_ORDER.map((cat) => {
          const meta = CATEGORY_META[cat];
          const wCount = summary.white.counts[cat];
          const bCount = summary.black.counts[cat];
          return (
            <div
              key={cat}
              className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center py-1.5 text-xs"
            >
              <span className="font-mono font-semibold text-[#E8ECF1]">{wCount}</span>
              <span className="flex items-center justify-center gap-2 text-[#B4BCC8]">
                <span
                  className="font-mono font-bold w-5 text-center"
                  style={{ color: meta.color }}
                >
                  {meta.symbol}
                </span>
                <span>{meta.label}</span>
              </span>
              <span className="font-mono font-semibold text-[#E8ECF1] text-right">
                {bCount}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

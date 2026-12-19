import {
  CATEGORY_META,
  type GameAnalysisSummary,
  type GamePhaseId,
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

const PHASE_ROWS: Array<{ id: GamePhaseId; label: string }> = [
  { id: 'opening', label: 'Eröffnung' },
  { id: 'middlegame', label: 'Mittelspiel' },
  { id: 'endgame', label: 'Endspiel' },
];

function formatAccuracy(val: number | null): string {
  if (val === null) return '–';
  return `${val.toFixed(1).replace('.', ',')}%`;
}

function getPhaseTone(val: number | null): string {
  if (val === null) return 'text-[#6B768C]';
  if (val >= 88) return 'text-emerald-300';
  if (val >= 72) return 'text-cyan-200';
  if (val >= 55) return 'text-amber-200';
  return 'text-rose-300';
}

/**
 * Chess.com-style Game Review Report Card showing accuracy %,
 * estimated Performance Elo ("Game Rating"), phase-by-phase breakdown,
 * and move classification counts per side.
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
    <div className="studio-panel rounded-2xl overflow-hidden" data-testid="analysis-summary">
      {/* Header row with accuracy scores */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 py-4 border-b border-white/[0.08] bg-black/20">
        <div className="min-w-0">
          <div className="text-xs text-[#9AA4B8] truncate">{whiteName}</div>
          <div className="font-mono text-2xl font-semibold text-[#F6F8FC] leading-tight mt-0.5">
            {summary.white.accuracy.toFixed(1).replace('.', ',')}%
          </div>
        </div>
        <div className="text-xs font-medium text-[#737E94] px-2">Genauigkeit</div>
        <div className="min-w-0 text-right">
          <div className="text-xs text-[#9AA4B8] truncate">{blackName}</div>
          <div className="font-mono text-2xl font-semibold text-[#F6F8FC] leading-tight mt-0.5">
            {summary.black.accuracy.toFixed(1).replace('.', ',')}%
          </div>
        </div>
      </div>

      {/* Estimated Performance Elo ("Game Rating") */}
      <div
        className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-5 py-3 border-b border-white/[0.08] bg-gradient-to-r from-indigo-500/[0.07] via-violet-500/[0.06] to-cyan-500/[0.07]"
        data-testid="estimated-elo-row"
      >
        <div>
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg border border-indigo-400/35 bg-indigo-500/15 font-mono text-sm font-bold text-indigo-100">
            {summary.white.estimatedElo}
          </span>
        </div>
        <div className="text-center">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-cyan-200/90">
            Spiel-Elo
          </div>
          <div className="text-[10px] text-[#7D88A0]">geschätzte Leistung</div>
        </div>
        <div className="text-right">
          <span className="inline-flex items-center px-2.5 py-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 font-mono text-sm font-bold text-cyan-100">
            {summary.black.estimatedElo}
          </span>
        </div>
      </div>

      {/* Phase-by-phase accuracy (Eröffnung / Mittelspiel / Endspiel) */}
      <div
        className="px-5 py-3 border-b border-white/[0.08] bg-black/10 space-y-2"
        data-testid="phase-accuracy-breakdown"
      >
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[#8F99B0] text-center">
          Phasen-Genauigkeit
        </div>
        <div className="space-y-1.5">
          {PHASE_ROWS.map((phase) => {
            const w = summary.white.phases[phase.id];
            const b = summary.black.phases[phase.id];
            return (
              <div
                key={phase.id}
                className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs py-1"
              >
                <div className="flex items-center gap-2">
                  <span className={`font-mono font-semibold w-14 ${getPhaseTone(w.accuracy)}`}>
                    {formatAccuracy(w.accuracy)}
                  </span>
                  <div className="hidden sm:block flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    {w.accuracy !== null && (
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-cyan-400"
                        style={{ width: `${Math.max(6, Math.min(100, w.accuracy))}%` }}
                      />
                    )}
                  </div>
                </div>
                <span className="text-[#C7D0E3] font-medium px-2 text-center">
                  {phase.label}
                </span>
                <div className="flex items-center justify-end gap-2">
                  <div className="hidden sm:block flex-1 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                    {b.accuracy !== null && (
                      <div
                        className="h-full rounded-full bg-gradient-to-l from-violet-400 to-cyan-400 ml-auto"
                        style={{ width: `${Math.max(6, Math.min(100, b.accuracy))}%` }}
                      />
                    )}
                  </div>
                  <span
                    className={`font-mono font-semibold w-14 text-right ${getPhaseTone(b.accuracy)}`}
                  >
                    {formatAccuracy(b.accuracy)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Category matrix */}
      <div className="px-5 py-2.5 divide-y divide-white/[0.06]">
        {DISPLAY_ORDER.map((cat) => {
          const meta = CATEGORY_META[cat];
          const wCount = summary.white.counts[cat];
          const bCount = summary.black.counts[cat];
          return (
            <div
              key={cat}
              className="grid grid-cols-[2.5rem_1fr_2.5rem] items-center py-2 text-xs"
            >
              <span className="font-mono font-semibold text-[#F2F4F9]">{wCount}</span>
              <span className="flex items-center justify-center gap-2 text-[#DCE3F0]">
                <span
                  className="font-mono font-bold w-5 text-center"
                  style={{ color: meta.color }}
                >
                  {meta.symbol}
                </span>
                <span>{meta.label}</span>
              </span>
              <span className="font-mono font-semibold text-[#F2F4F9] text-right">
                {bCount}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

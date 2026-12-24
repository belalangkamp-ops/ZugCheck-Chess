import { Clock, Sparkles, Trophy } from 'lucide-react';
import {
  CATEGORY_META,
  type AnalyzedMove,
  type GameAnalysisSummary,
  type GamePhaseId,
} from '../types/chess';
import { formatMoveTimeSpent } from '../analysis/pgnParser';
import { isFilteredKeyMoveCategory } from '../analysis/reviewHighlights';

interface ReportSidebarTabProps {
  summary: GameAnalysisSummary | null;
  moves: AnalyzedMove[];
  whiteName: string;
  blackName: string;
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

const PHASES: Array<{ id: GamePhaseId; label: string }> = [
  { id: 'opening', label: 'Eröffnung' },
  { id: 'middlegame', label: 'Mittelspiel' },
  { id: 'endgame', label: 'Endspiel' },
];

function fmtAcc(val: number | null): string {
  if (val === null) return '–';
  return `${val.toFixed(1).replace('.', ',')}%`;
}

/**
 * Chess.com-style compact Report Card ("Bericht") directly inside the right analysis sidebar.
 * Displays Accuracy %, Game Rating (Elo), Phase accuracy, Time stats, and clickable Key Moments.
 */
export function ReportSidebarTab({
  summary,
  moves,
  whiteName,
  blackName,
  currentPly,
  onSelectPly,
}: ReportSidebarTabProps) {
  if (!summary) {
    return (
      <div
        className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2 text-[#808BA4]"
        data-testid="report-sidebar-empty"
      >
        <Trophy className="w-6 h-6 text-indigo-300/70" aria-hidden="true" />
        <p className="text-xs leading-relaxed max-w-[240px]">
          Starte die Analyse unten, um Genauigkeit, Spiel-Elo, Phasen-Noten und kritische Wendepunkte hier zu sehen.
        </p>
      </div>
    );
  }

  const keyMoments = moves.filter((m) => isFilteredKeyMoveCategory(m.category));

  return (
    <div
      className="dark-scroll flex-1 overflow-y-auto px-3.5 py-3 space-y-3"
      data-testid="report-sidebar-panel"
    >
      {/* Accuracy & Game Rating Comparison */}
      <div className="rounded-xl border border-white/[0.08] bg-black/25 p-3 space-y-2.5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="min-w-0">
            <div className="text-[11px] text-[#9AA4B8] truncate">{whiteName}</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#F5F7FC]">
              {summary.white.accuracy.toFixed(1).replace('.', ',')}%
            </div>
          </div>
          <span className="text-[10px] font-medium text-[#737E94]">Genauigkeit</span>
          <div className="min-w-0 text-right">
            <div className="text-[11px] text-[#9AA4B8] truncate">{blackName}</div>
            <div className="font-mono tabular-nums text-lg font-bold text-[#F5F7FC]">
              {summary.black.accuracy.toFixed(1).replace('.', ',')}%
            </div>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 pt-2 border-t border-white/[0.07]">
          <div>
            <span className="font-mono tabular-nums text-sm font-bold text-indigo-200">
              {summary.white.estimatedElo}
            </span>
          </div>
          <span className="text-[10px] font-medium text-cyan-200/90">Spiel-Elo</span>
          <div className="text-right">
            <span className="font-mono tabular-nums text-sm font-bold text-cyan-200">
              {summary.black.estimatedElo}
            </span>
          </div>
        </div>
      </div>

      {/* Phase Breakdown */}
      <div className="rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5 space-y-1.5">
        <div className="text-[11px] font-semibold text-[#A4B0C6]">Phasen-Bewertung</div>
        {PHASES.map((p) => (
          <div
            key={p.id}
            className="grid grid-cols-[4rem_1fr_4rem] items-center text-xs py-0.5"
          >
            <span className="font-mono tabular-nums font-semibold text-[#DCE3F0]">
              {fmtAcc(summary.white.phases[p.id].accuracy)}
            </span>
            <span className="text-center text-[#98A3BA] text-[11px]">{p.label}</span>
            <span className="font-mono tabular-nums font-semibold text-[#DCE3F0] text-right">
              {fmtAcc(summary.black.phases[p.id].accuracy)}
            </span>
          </div>
        ))}
      </div>

      {/* Time Management Compact Summary */}
      {summary.hasClockData && (
        <div
          className="rounded-xl border border-white/[0.08] bg-black/20 px-3 py-2.5 space-y-1.5"
          data-testid="report-time-stats"
        >
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A4B0C6]">
            <Clock className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
            <span>Zeitverbrauch</span>
          </div>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center text-[11px] gap-2">
            <span className="font-mono tabular-nums text-[#E2E8F5]">
              Ø {formatMoveTimeSpent(summary.white.timeStats.avgSeconds) || '–'}
            </span>
            <span className="text-[#7B869E]">pro Zug</span>
            <span className="font-mono tabular-nums text-[#E2E8F5] text-right">
              Ø {formatMoveTimeSpent(summary.black.timeStats.avgSeconds) || '–'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/[0.06]">
            {summary.white.timeStats.maxMovePly !== null ? (
              <button
                type="button"
                onClick={() => onSelectPly(summary.white.timeStats.maxMovePly!)}
                className="text-left text-[11px] text-[#9EB0CE] hover:text-white truncate"
              >
                Max W: <span className="font-mono text-amber-200">{summary.white.timeStats.maxMoveLabel}</span> ({formatMoveTimeSpent(summary.white.timeStats.maxSeconds)})
              </button>
            ) : (
              <span />
            )}
            {summary.black.timeStats.maxMovePly !== null ? (
              <button
                type="button"
                onClick={() => onSelectPly(summary.black.timeStats.maxMovePly!)}
                className="text-right text-[11px] text-[#9EB0CE] hover:text-white truncate"
              >
                Max S: <span className="font-mono text-amber-200">{summary.black.timeStats.maxMoveLabel}</span> ({formatMoveTimeSpent(summary.black.timeStats.maxSeconds)})
              </button>
            ) : (
              <span />
            )}
          </div>
        </div>
      )}

      {/* Critical Moments Jump List */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-[#A4B0C6]">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
            <span>Schlüsselmomente ({keyMoments.length})</span>
          </span>
        </div>
        {keyMoments.length === 0 ? (
          <div className="text-xs text-[#737E94] py-2">Keine groben Fehler oder Top-Momente markiert.</div>
        ) : (
          <div className="space-y-1">
            {keyMoments.map((m) => {
              const meta = CATEGORY_META[m.category];
              const active = m.ply === currentPly;
              return (
                <button
                  key={m.ply}
                  type="button"
                  onClick={() => onSelectPly(m.ply)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                    active
                      ? 'border-indigo-400/55 bg-indigo-500/20 text-white'
                      : 'border-white/[0.07] bg-white/[0.02] text-[#D8E0F0] hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="font-mono font-bold w-5 text-center shrink-0"
                      style={{ color: meta.color }}
                    >
                      {meta.symbol}
                    </span>
                    <span className="font-mono font-semibold truncate">
                      {m.moveNumber}.{m.color === 'b' ? '..' : ''} {m.san}
                    </span>
                  </span>
                  <span className="text-[11px] text-[#8F99B0] shrink-0">{meta.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

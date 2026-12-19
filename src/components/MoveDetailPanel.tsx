import { Loader2, Search } from 'lucide-react';
import {
  CATEGORY_META,
  DEEP_CHECK_CONFIG,
  type AnalyzedMove,
  type ParsedMove,
  type PvLine,
} from '../types/chess';
import {
  formatEpLossPercent,
  formatScore,
  formatScoreDelta,
} from '../analysis/expectedPoints';

interface StandaloneDeepCheck {
  depth: number;
  lines: PvLine[];
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  sideToMove: 'w' | 'b';
}

interface MoveDetailPanelProps {
  move: ParsedMove | null;
  analyzed: AnalyzedMove | null;
  standaloneDeepCheck?: StandaloneDeepCheck | null;
  isDeepChecking: boolean;
  deepCheckError: string | null;
  onDeepCheck: (ply: number) => void;
}

function formatLineMoves(line: PvLine): string {
  if (line.sanMoves.length > 0) {
    return line.sanMoves.join(' ');
  }
  return line.uciMoves.join(' ');
}

/**
 * Strictly compact move inspection panel per user specification:
 * Shows ONLY category, evaluation difference, best alternative move,
 * Stockfish principal variation(s), and the „Tiefer prüfen“ button.
 * No verbose coach explanation prose.
 */
export function MoveDetailPanel({
  move,
  analyzed,
  standaloneDeepCheck = null,
  isDeepChecking,
  deepCheckError,
  onDeepCheck,
}: MoveDetailPanelProps) {
  if (!move) {
    return (
      <div className="px-4 py-3.5 border-b border-[#262B33] text-sm text-[#8B94A3]">
        Startstellung · Wähle einen Zug oder starte die Analyse.
      </div>
    );
  }

  const moveLabel = `${move.moveNumber}.${move.color === 'b' ? '..' : ''} ${move.san}`;

  if (!analyzed) {
    return (
      <div className="px-4 py-3.5 border-b border-[#262B33] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-semibold text-[#F0F3F7]">
                {moveLabel}
              </span>
              <span className="text-xs text-[#7E8794]">
                {standaloneDeepCheck ? '· Tiefgeprüft' : '· Noch nicht analysiert'}
              </span>
            </div>
            {move.openingName && (
              <div className="text-xs text-[#C29B6B] mt-0.5 truncate">
                {move.openingName}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDeepCheck(move.ply)}
            disabled={isDeepChecking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#323A46] bg-[#1F242B] text-xs font-medium text-[#E8ECF1] hover:bg-[#282F38] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
            title={`Tiefe ${DEEP_CHECK_CONFIG.depth}+ mit MultiPV ${DEEP_CHECK_CONFIG.multiPv} nachrechnen`}
          >
            {isDeepChecking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isDeepChecking ? 'Prüfe...' : 'Tiefer prüfen'}
          </button>
        </div>

        {standaloneDeepCheck && (
          <div className="space-y-1.5 pt-2 border-t border-[#22272F]">
            <div className="flex items-center justify-between text-xs text-[#8B94A3]">
              <span>
                Bester Zug:{' '}
                <strong className="font-mono text-[#81B64C]">
                  {standaloneDeepCheck.bestMoveSan ?? '–'}
                </strong>
              </span>
              <span className="font-mono text-[11px] text-[#6E7785]">
                Tiefe {standaloneDeepCheck.depth} · MultiPV {standaloneDeepCheck.lines.length}
              </span>
            </div>
            {standaloneDeepCheck.lines.slice(0, 3).map((line) => (
              <div
                key={line.multipv}
                className="flex items-baseline gap-2 px-2.5 py-1.5 rounded-[4px] bg-[#14171C] text-xs"
              >
                <span className="font-mono font-semibold text-[#E8ECF1] w-11 shrink-0">
                  {formatScore(line.score, standaloneDeepCheck.sideToMove)}
                </span>
                <span className="font-mono text-[#B8C0CC] truncate" title={formatLineMoves(line)}>
                  {formatLineMoves(line)}
                </span>
              </div>
            ))}
          </div>
        )}

        {deepCheckError && (
          <div className="text-xs text-[#E06C75]" role="alert">
            {deepCheckError}
          </div>
        )}
      </div>
    );
  }

  const meta = CATEGORY_META[analyzed.category];
  const scoreBeforeStr = formatScore(analyzed.evalBefore.score, analyzed.evalBefore.sideToMove);
  const scoreAfterStr = formatScore(analyzed.evalAfter.score, analyzed.evalAfter.sideToMove);
  const deltaStr = formatScoreDelta(
    analyzed.evalBefore.score,
    analyzed.evalAfter.score,
    analyzed.color,
    analyzed.epLoss
  );
  const epLossStr = formatEpLossPercent(analyzed.epLoss);

  const activeBestSan = analyzed.deepCheck?.bestMoveSan ?? analyzed.bestMoveSan;
  const activeLines = analyzed.deepCheck?.lines ?? analyzed.topLines;
  const activeDepth = analyzed.deepCheck?.depth ?? analyzed.evalBefore.depth;

  return (
    <div className="px-4 py-3.5 border-b border-[#262B33] space-y-3">
      {/* Row 1: Move + Category + Deep Check Action */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <span className="font-mono text-base font-semibold text-[#F0F3F7] whitespace-nowrap">
              {moveLabel}
            </span>
            <span
              className="inline-flex items-center gap-1.5 text-sm font-semibold whitespace-nowrap"
              style={{ color: meta.color }}
            >
              <span className="font-mono">{meta.symbol}</span>
              <span>{meta.label}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onDeepCheck(analyzed.ply)}
            disabled={isDeepChecking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#354032] bg-[#20271E] text-xs font-medium text-[#D7E6D1] hover:bg-[#2A3327] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
            title={`Tiefe ${DEEP_CHECK_CONFIG.depth}+ mit MultiPV ${DEEP_CHECK_CONFIG.multiPv} nachrechnen`}
          >
            {isDeepChecking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {isDeepChecking ? 'Prüfe...' : 'Tiefer prüfen'}
          </button>
        </div>

        <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap text-xs text-[#9AA4B2] font-mono">
          <span className="whitespace-nowrap">
            {scoreBeforeStr} → {scoreAfterStr}
          </span>
          {analyzed.evalBefore.score.mate === null &&
            analyzed.evalAfter.score.mate === null && (
              <>
                <span aria-hidden="true" className="text-[#4B5461]">·</span>
                <span className="whitespace-nowrap">{deltaStr}</span>
              </>
            )}
          <span aria-hidden="true" className="text-[#4B5461]">·</span>
          <span className="whitespace-nowrap">EP {epLossStr}</span>
        </div>
      </div>

      {/* Row 2: Best alternative move */}
      <div className="flex items-center justify-between gap-3 text-xs pt-2 border-t border-[#22272F]">
        <span className="text-[#8B94A3]">Bester Alternativzug</span>
        <span className="font-mono font-semibold text-[#81B64C]">
          {activeBestSan
            ? activeBestSan === analyzed.san
              ? `${activeBestSan} (gespielt)`
              : activeBestSan
            : '–'}
        </span>
      </div>

      {/* Row 3: Top Principal Variation(s) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[#8B94A3]">
          <span>
            {analyzed.deepCheck
              ? `MultiPV ${analyzed.deepCheck.lines.length} Varianten`
              : 'Top-Hauptvariante'}
          </span>
          <span className="font-mono text-[11px] text-[#6E7785]">
            Tiefe {activeDepth}
          </span>
        </div>

        {activeLines.length > 0 ? (
          <div className="space-y-1">
            {(analyzed.deepCheck ? activeLines.slice(0, 3) : activeLines.slice(0, 1)).map(
              (line) => (
                <div
                  key={line.multipv}
                  className="flex items-baseline gap-2 px-2.5 py-1.5 rounded-[4px] bg-[#14171C] text-xs"
                >
                  <span className="font-mono font-semibold text-[#E8ECF1] w-11 shrink-0">
                    {formatScore(line.score, analyzed.evalBefore.sideToMove)}
                  </span>
                  <span className="font-mono text-[#B8C0CC] truncate" title={formatLineMoves(line)}>
                    {formatLineMoves(line)}
                  </span>
                </div>
              )
            )}
          </div>
        ) : (
          <div className="text-xs text-[#6E7785]">Keine Hauptvariante verfügbar.</div>
        )}
      </div>

      {deepCheckError && (
        <div className="text-xs text-[#E06C75]" role="alert">
          {deepCheckError}
        </div>
      )}
    </div>
  );
}

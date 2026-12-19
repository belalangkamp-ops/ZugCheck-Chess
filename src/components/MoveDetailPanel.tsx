import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  CATEGORY_META,
  DEEP_CHECK_CONFIG,
  type AnalyzedMove,
  type MoveCategory,
  type ParsedMove,
  type PvLine,
} from '../types/chess';
import {
  formatEpLossPercent,
  formatScore,
  formatScoreDelta,
} from '../analysis/expectedPoints';
import { getKeyMomentCallout } from '../analysis/reviewHighlights';
import { generateCoachInsight, type LineReplayStep } from '../analysis/coachInsights';

interface StandaloneDeepCheck {
  depth: number;
  lines: PvLine[];
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  sideToMove: 'w' | 'b';
}

export interface RetryPanelState {
  ply: number;
  bestMoveSan: string | null;
  hintLevel: 0 | 1 | 2;
  status: 'prompt' | 'checking' | 'success' | 'almost' | 'wrong';
  triedMove: {
    san: string;
    category: MoveCategory;
    message: string;
  } | null;
}

export interface ShowLinePanelState {
  ply: number;
  steps: LineReplayStep[];
  stepIndex: number;
  isPlaying: boolean;
}

interface MoveDetailPanelProps {
  move: ParsedMove | null;
  analyzed: AnalyzedMove | null;
  standaloneDeepCheck?: StandaloneDeepCheck | null;
  isDeepChecking: boolean;
  deepCheckError: string | null;
  onDeepCheck: (ply: number) => void;
  retryState?: RetryPanelState | null;
  showLineState?: ShowLinePanelState | null;
  onStartRetry?: (ply: number) => void;
  onResetRetry?: () => void;
  onHintRetry?: () => void;
  onStartShowLine?: (ply: number) => void;
  onToggleShowLinePlay?: () => void;
  onStepShowLine?: (stepIdx: number) => void;
  onExitSubMode?: () => void;
}

function formatLineMoves(line: PvLine): string {
  if (line.sanMoves.length > 0) {
    return line.sanMoves.join(' ');
  }
  return line.uciMoves.join(' ');
}

/**
 * Chess.com-style Coach & Move Inspection panel featuring:
 * - Concrete tactical/positional Coach explanations
 * - Interactive "Nochmal versuchen" (Retry) mode
 * - Animated "Folge zeigen" (Show Moves) board replay
 * - EP metrics, Stockfish PV lines, and „Tiefer prüfen“
 */
export function MoveDetailPanel({
  move,
  analyzed,
  standaloneDeepCheck = null,
  isDeepChecking,
  deepCheckError,
  onDeepCheck,
  retryState = null,
  showLineState = null,
  onStartRetry,
  onResetRetry,
  onHintRetry,
  onStartShowLine,
  onToggleShowLinePlay,
  onStepShowLine,
  onExitSubMode,
}: MoveDetailPanelProps) {
  if (!move) {
    return (
      <div className="px-4 py-3.5 border-b border-white/[0.08] text-sm text-[#8F99B0]">
        Startstellung · Wähle einen Zug oder starte die Analyse.
      </div>
    );
  }

  const moveLabel = `${move.moveNumber}.${move.color === 'b' ? '..' : ''} ${move.san}`;

  // Active Interactive Retry Sub-Mode
  if (retryState && analyzed) {
    const statusBox =
      retryState.status === 'success'
        ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-100'
        : retryState.status === 'almost'
        ? 'border-amber-400/45 bg-amber-500/12 text-amber-100'
        : retryState.status === 'wrong'
        ? 'border-rose-400/45 bg-rose-500/12 text-rose-100'
        : 'border-cyan-400/35 bg-cyan-500/10 text-cyan-100';

    return (
      <div
        className="px-4 py-3.5 border-b border-white/[0.08] space-y-3"
        data-testid="retry-panel"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <RotateCcw className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#F6F8FF] truncate">
              Nochmal versuchen · statt {moveLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onExitSubMode}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#DCE3F0] hover:bg-white/[0.08] shrink-0"
          >
            <ArrowLeft className="w-3 h-3" aria-hidden="true" />
            Zurück
          </button>
        </div>

        <div className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${statusBox}`}>
          {retryState.status === 'prompt' && (
            <>
              <div className="font-semibold">
                Finde den stärkeren Zug direkt auf dem Brett!
              </div>
              <div className="text-[#C7D2E5]">
                {retryState.hintLevel === 1
                  ? 'Tipp aktiv: Achte auf das cyan markierte Feld.'
                  : retryState.hintLevel === 2
                  ? 'Pfeil-Tipp aktiv: Der grüne Pfeil zeigt den besten Zug.'
                  : 'Klicke eine deiner Figuren und ziehe auf das Zielfeld.'}
              </div>
            </>
          )}
          {retryState.status === 'checking' && (
            <div className="flex items-center gap-2 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Stockfish prüft deinen Zug…</span>
            </div>
          )}
          {retryState.status !== 'prompt' &&
            retryState.status !== 'checking' &&
            retryState.triedMove && (
              <div className="flex items-start gap-2">
                {retryState.status === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                ) : retryState.status === 'almost' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-0.5">
                  <div className="font-semibold">
                    {retryState.triedMove.san} · {CATEGORY_META[retryState.triedMove.category].label}
                  </div>
                  <div className="opacity-90">{retryState.triedMove.message}</div>
                </div>
              </div>
            )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {retryState.triedMove ? (
            <button
              type="button"
              onClick={onResetRetry}
              className="rgb-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Erneut versuchen
            </button>
          ) : (
            <button
              type="button"
              onClick={onHintRetry}
              disabled={retryState.hintLevel >= 2}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/40 bg-amber-500/12 text-xs font-medium text-amber-100 hover:bg-amber-500/20 disabled:opacity-45"
            >
              <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
              {retryState.hintLevel === 0 ? 'Tipp (Figur)' : retryState.hintLevel === 1 ? 'Tipp (Pfeil)' : 'Tipp aktiv'}
            </button>
          )}
          {onStartShowLine && (
            <button
              type="button"
              onClick={() => onStartShowLine(retryState.ply)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              Folge zeigen
            </button>
          )}
        </div>
      </div>
    );
  }

  // Active Show-Line Replay Sub-Mode
  if (showLineState && analyzed) {
    return (
      <div
        className="px-4 py-3.5 border-b border-white/[0.08] space-y-3"
        data-testid="show-line-panel"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Play className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#F6F8FF] truncate">
              Beste Folge · statt {moveLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onExitSubMode}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#DCE3F0] hover:bg-white/[0.08] shrink-0"
          >
            <ArrowLeft className="w-3 h-3" aria-hidden="true" />
            Zurück zur Partie
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {showLineState.steps.map((s, idx) => {
            const active = idx === showLineState.stepIndex;
            return (
              <button
                key={`${s.plyOffset}-${s.uci}`}
                type="button"
                onClick={() => onStepShowLine?.(idx)}
                className={`px-2 py-1 rounded-md font-mono text-xs transition-colors ${
                  active
                    ? 'bg-emerald-500/25 border border-emerald-400/55 text-emerald-100 font-semibold'
                    : 'bg-white/[0.04] border border-white/10 text-[#C8D1E2] hover:bg-white/[0.08]'
                }`}
              >
                {s.san}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleShowLinePlay}
              className="rgb-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold"
            >
              {showLineState.isPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  Abspielen
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => onStepShowLine?.(Math.max(-1, showLineState.stepIndex - 1))}
              disabled={showLineState.stepIndex <= -1}
              aria-label="Folge Schritt zurück"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/10 bg-white/[0.04] text-[#DCE3F0] hover:bg-white/[0.08] disabled:opacity-35"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onStepShowLine?.(
                  Math.min(showLineState.steps.length - 1, showLineState.stepIndex + 1)
                )
              }
              disabled={showLineState.stepIndex >= showLineState.steps.length - 1}
              aria-label="Folge Schritt vor"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-white/10 bg-white/[0.04] text-[#DCE3F0] hover:bg-white/[0.08] disabled:opacity-35"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <span className="font-mono text-[11px] text-[#8F99B0]">
            Schritt {Math.max(0, showLineState.stepIndex + 1)} / {showLineState.steps.length}
          </span>
        </div>
      </div>
    );
  }

  if (!analyzed) {
    return (
      <div className="px-4 py-3.5 border-b border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-base font-semibold text-[#F4F6FC]">
                {moveLabel}
              </span>
              <span className="text-xs text-[#808BA4]">
                {standaloneDeepCheck ? '· Tiefgeprüft' : '· Noch nicht analysiert'}
              </span>
            </div>
            {move.openingName && (
              <div className="text-xs text-amber-300/90 mt-0.5 truncate">
                {move.openingName}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => onDeepCheck(move.ply)}
            disabled={isDeepChecking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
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
          <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center justify-between text-xs text-[#8F99B0]">
              <span>
                Bester Zug:{' '}
                <strong className="font-mono text-emerald-300">
                  {standaloneDeepCheck.bestMoveSan ?? '–'}
                </strong>
              </span>
              <span className="font-mono text-[11px] text-[#737E94]">
                Tiefe {standaloneDeepCheck.depth} · MultiPV {standaloneDeepCheck.lines.length}
              </span>
            </div>
            {standaloneDeepCheck.lines.slice(0, 3).map((line) => (
              <div
                key={line.multipv}
                className="studio-well flex items-baseline gap-2 px-2.5 py-1.5 rounded-lg text-xs"
              >
                <span className="font-mono font-semibold text-[#EDF0F7] w-11 shrink-0">
                  {formatScore(line.score, standaloneDeepCheck.sideToMove)}
                </span>
                <span className="font-mono text-[#BAC4D8] truncate" title={formatLineMoves(line)}>
                  {formatLineMoves(line)}
                </span>
              </div>
            ))}
          </div>
        )}

        {deepCheckError && (
          <div className="text-xs text-rose-300" role="alert">
            {deepCheckError}
          </div>
        )}
      </div>
    );
  }

  const meta = CATEGORY_META[analyzed.category];
  const keyCallout = getKeyMomentCallout(analyzed.category);
  const coachInsight = generateCoachInsight(analyzed);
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

  const canRetry =
    Boolean(onStartRetry) &&
    (analyzed.category === 'inaccuracy' ||
      analyzed.category === 'mistake' ||
      analyzed.category === 'miss' ||
      analyzed.category === 'blunder' ||
      (Boolean(activeBestSan) && activeBestSan !== analyzed.san));

  const canShowLine =
    Boolean(onStartShowLine) && activeLines.length > 0 && activeLines[0].uciMoves.length > 0;

  const calloutCardClass =
    analyzed.category === 'brilliant'
      ? 'rgb-card-emerald'
      : analyzed.category === 'great'
      ? 'rgb-card-blue'
      : analyzed.category === 'excellent'
      ? 'rgb-card'
      : analyzed.category === 'mistake'
      ? 'border border-amber-400/40 bg-amber-500/10'
      : 'border border-rose-500/45 bg-rose-500/10';

  return (
    <div className="px-4 py-3.5 border-b border-white/[0.08] space-y-2.5">
      {/* Prominent Coach Banner for Filtered Key Moments (Top-Züge & Fehler/Verpasstes) */}
      {keyCallout ? (
        <div
          className={`${calloutCardClass} rounded-xl px-3.5 py-2.5 flex items-start gap-3`}
          data-testid={keyCallout.kind === 'highlight' ? 'highlight-banner' : 'mistake-banner'}
        >
          <div
            className="flex items-center justify-center w-8 h-8 rounded-lg font-mono text-sm font-bold shrink-0 shadow-md mt-0.5"
            style={{
              backgroundColor: meta.color,
              color:
                analyzed.category === 'great' ||
                analyzed.category === 'blunder' ||
                analyzed.category === 'miss'
                  ? '#FFFFFF'
                  : '#0B0E14',
            }}
          >
            {meta.symbol}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F6F8FF] min-w-0">
                {keyCallout.kind === 'highlight' ? (
                  <Sparkles className="w-3.5 h-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                ) : (
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      analyzed.category === 'mistake' ? 'text-amber-300' : 'text-rose-300'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{coachInsight.headline}</span>
              </div>
              <span className="text-[10px] font-mono uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/10 text-[#DCE3F0] shrink-0">
                {coachInsight.tag}
              </span>
            </div>
            <p className="text-xs text-[#C7D2E5] leading-snug" data-testid="coach-explanation">
              {coachInsight.explanation}
            </p>
          </div>
        </div>
      ) : (
        <div
          className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 space-y-0.5"
          data-testid="coach-explanation"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#E8EEF9]">
            <span className="truncate">{coachInsight.headline}</span>
            <span className="text-[10px] font-mono uppercase tracking-wide text-[#8F99B0] shrink-0">
              {coachInsight.tag}
            </span>
          </div>
          <p className="text-xs text-[#9AA6BD] leading-snug">
            {coachInsight.explanation}
          </p>
        </div>
      )}

      {/* Row 1: Move + Category + Deep Check Action */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <span className="font-mono text-base font-semibold text-[#F4F6FC] whitespace-nowrap">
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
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

        <div className="flex items-center gap-x-2 gap-y-0.5 flex-wrap text-xs text-[#98A3BA] font-mono">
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

      {/* Interactive Coach Actions: Retry ("Nochmal versuchen") & Show Moves ("Folge zeigen") */}
      {(canRetry || canShowLine) && (
        <div className="flex items-center gap-2 flex-wrap pt-1">
          {canRetry && (
            <button
              type="button"
              onClick={() => onStartRetry?.(analyzed.ply)}
              className="rgb-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Nochmal versuchen
            </button>
          )}
          {canShowLine && (
            <button
              type="button"
              onClick={() => onStartShowLine?.(analyzed.ply)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/12 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/20 transition-colors"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              Folge zeigen
            </button>
          )}
        </div>
      )}

      {/* Row 2: Best alternative move & PV */}
      <div className="space-y-1.5 pt-1.5 border-t border-white/[0.07]">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="text-[#8F99B0]">
            {analyzed.deepCheck
              ? `MultiPV ${analyzed.deepCheck.lines.length} Varianten`
              : 'Bester Zug / Variante'}
            {' · '}
            <span className="font-mono text-[#737E94]">T{activeDepth}</span>
          </span>
          <span className="font-mono font-semibold text-emerald-300">
            {activeBestSan
              ? activeBestSan === analyzed.san
                ? `${activeBestSan} (gespielt)`
                : activeBestSan
              : '–'}
          </span>
        </div>

        {activeLines.length > 0 ? (
          <div className="space-y-1">
            {(analyzed.deepCheck ? activeLines.slice(0, 3) : activeLines.slice(0, 1)).map(
              (line) => (
                <div
                  key={line.multipv}
                  className="studio-well flex items-baseline gap-2 px-2.5 py-1.5 rounded-lg text-xs"
                >
                  <span className="font-mono font-semibold text-[#EDF0F7] w-11 shrink-0">
                    {formatScore(line.score, analyzed.evalBefore.sideToMove)}
                  </span>
                  <span className="font-mono text-[#BAC4D8] truncate" title={formatLineMoves(line)}>
                    {formatLineMoves(line)}
                  </span>
                </div>
              )
            )}
          </div>
        ) : (
          <div className="text-xs text-[#737E94]">Keine Hauptvariante verfügbar.</div>
        )}
      </div>

      {deepCheckError && (
        <div className="text-xs text-rose-300" role="alert">
          {deepCheckError}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  GitBranch,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import {
  CATEGORY_META,
  DEEP_CHECK_CONFIG,
  type AnalyzedMove,
  type MoveCategory,
  type ParsedMove,
  type PositionEvaluation,
  type PvLine,
  type ScoreValue,
} from '../types/chess';
import {
  expectedWdlPercentages,
  formatEpLossPercent,
  formatScore,
  formatScoreCompact,
  formatScoreDelta,
} from '../analysis/expectedPoints';
import { formatMoveTimeSpent } from '../analysis/pgnParser';
import { getKeyMomentCallout } from '../analysis/reviewHighlights';
import {
  COACH_PERSONAS,
  generateCoachInsight,
  type CoachPersonaId,
  type LineReplayStep,
} from '../analysis/coachInsights';
import type { ThreatDetection } from '../analysis/threats';
import { CoachAvatar } from './CoachAvatar';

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

export interface SandboxPanelState {
  anchorLabel: string;
  currentFen: string;
  sideToMove: 'w' | 'b';
  steps: Array<{
    uci: string;
    san: string;
    moveNumber: number;
    color: 'w' | 'b';
  }>;
  stepIndex: number;
  evalResult: PositionEvaluation | null;
  isEvaluating: boolean;
  threat: ThreatDetection | null;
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
  sandboxState?: SandboxPanelState | null;
  threatDetection?: ThreatDetection | null;
  showThreatArrow?: boolean;
  coachPersona?: CoachPersonaId;
  onCoachPersonaChange?: (persona: CoachPersonaId) => void;
  onPreviewUciChange?: (uci: string | null) => void;
  onHighlightSquaresChange?: (squares: string[]) => void;
  onStartRetry?: (ply: number) => void;
  onResetRetry?: () => void;
  onHintRetry?: () => void;
  onStartShowLine?: (ply: number) => void;
  onToggleShowLinePlay?: () => void;
  onStepShowLine?: (stepIdx: number) => void;
  onEnterSandbox?: (initialUci?: string) => void;
  onStepSandbox?: (stepIdx: number) => void;
  onResetSandbox?: () => void;
  onPlaySandboxUci?: (uci: string) => void;
  onPracticeFromPosition?: () => void;
  onExitSubMode?: () => void;
}

function formatLineMoves(line: PvLine): string {
  if (line.sanMoves.length > 0) {
    return line.sanMoves.join(' ');
  }
  return line.uciMoves.join(' ');
}

function WdlStrip({ score, sideToMove }: { score: ScoreValue; sideToMove: 'w' | 'b' }) {
  const wdl = expectedWdlPercentages(score, sideToMove);
  return (
    <div className="space-y-1" data-testid="wdl-bar">
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#9AA4B8]">
        <span>Weiß {wdl.whiteWinPct}%</span>
        <span>Remis {wdl.drawPct}%</span>
        <span>Schwarz {wdl.blackWinPct}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[#161923] border border-white/10">
        {wdl.whiteWinPct > 0 && (
          <div className="h-full bg-[#ECEFF5]" style={{ width: `${wdl.whiteWinPct}%` }} />
        )}
        {wdl.drawPct > 0 && (
          <div className="h-full bg-[#7A8499]" style={{ width: `${wdl.drawPct}%` }} />
        )}
        {wdl.blackWinPct > 0 && (
          <div className="h-full bg-[#242936]" style={{ width: `${wdl.blackWinPct}%` }} />
        )}
      </div>
    </div>
  );
}

/**
 * Chess.com-style Coach & Move Inspection panel featuring:
 * - Virtual Coach Avatar + Speech Bubble + Persona Switcher + German TTS Read-Aloud
 * - "Gespielt vs. Bester" comparison & board square motif highlights
 * - Win / Draw / Loss (WDL) percentage bar & hover-to-preview PV arrows
 * - Interactive Retry, Show Moves, Free Sandbox, Threat callouts & Practice vs Bot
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
  sandboxState = null,
  threatDetection = null,
  showThreatArrow = false,
  coachPersona = 'classic',
  onCoachPersonaChange,
  onPreviewUciChange,
  onHighlightSquaresChange,
  onStartRetry,
  onResetRetry,
  onHintRetry,
  onStartShowLine,
  onToggleShowLinePlay,
  onStepShowLine,
  onEnterSandbox,
  onStepSandbox,
  onResetSandbox,
  onPlaySandboxUci,
  onPracticeFromPosition,
  onExitSubMode,
}: MoveDetailPanelProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const canSpeak =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  useEffect(() => {
    setIsSpeaking(false);
    if (canSpeak) {
      window.speechSynthesis.cancel();
    }
    return () => {
      if (canSpeak) {
        window.speechSynthesis.cancel();
      }
    };
  }, [move?.ply, analyzed?.ply, coachPersona, canSpeak]);

  const handleToggleSpeech = (text: string) => {
    if (!canSpeak) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'de-DE';
    utterance.rate = 1.02;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  // Active Free Self-Analysis Sandbox Sub-Mode
  if (sandboxState) {
    const activeLines = sandboxState.evalResult?.lines ?? [];
    const activeDepth = sandboxState.evalResult?.depth ?? 0;
    const sideToMove = sandboxState.evalResult?.sideToMove ?? sandboxState.sideToMove;
    const topScore = sandboxState.evalResult?.score ?? { cp: 0, mate: null };

    return (
      <div
        className="px-4 py-3.5 border-b border-white/[0.08] space-y-2.5"
        data-testid="sandbox-panel"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <GitBranch className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-[#F6F8FF] truncate">
              Frei analysieren · {sandboxState.anchorLabel}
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

        {/* Sandbox branch trail + controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onStepSandbox?.(sandboxState.stepIndex - 1)}
              disabled={sandboxState.stepIndex <= -1}
              aria-label="Variante zurück"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-white/10 bg-white/[0.04] text-[#DCE3F0] hover:bg-white/[0.08] disabled:opacity-35"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onStepSandbox?.(sandboxState.stepIndex + 1)}
              disabled={sandboxState.stepIndex >= sandboxState.steps.length - 1}
              aria-label="Variante vor"
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg border border-white/10 bg-white/[0.04] text-[#DCE3F0] hover:bg-white/[0.08] disabled:opacity-35"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {sandboxState.steps.length > 0 && (
              <button
                type="button"
                onClick={onResetSandbox}
                className="px-2 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-[11px] text-[#C7D2E5] hover:bg-white/[0.08]"
              >
                Zurücksetzen
              </button>
            )}
          </div>

          {onPracticeFromPosition && (
            <button
              type="button"
              onClick={onPracticeFromPosition}
              data-testid="practice-from-pos-btn"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-400/45 bg-indigo-500/15 text-[11px] font-semibold text-indigo-100 hover:bg-indigo-500/25 transition-colors"
            >
              <Bot className="w-3.5 h-3.5" aria-hidden="true" />
              Ab hier gegen Bot
            </button>
          )}
        </div>

        {/* Clickable Sandbox moves */}
        {sandboxState.steps.length > 0 ? (
          <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto dark-scroll">
            {sandboxState.steps.map((s, idx) => {
              const active = idx === sandboxState.stepIndex;
              return (
                <button
                  key={`${idx}-${s.uci}`}
                  type="button"
                  onClick={() => onStepSandbox?.(idx)}
                  className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors ${
                    active
                      ? 'bg-cyan-500/25 border border-cyan-400/55 text-cyan-100 font-semibold'
                      : 'bg-white/[0.04] border border-white/10 text-[#C8D1E2] hover:bg-white/[0.08]'
                  }`}
                >
                  {s.color === 'w' ? `${s.moveNumber}. ` : idx === 0 ? `${s.moveNumber}... ` : ''}
                  {s.san}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="text-xs text-[#98A3BA]">
            Ziehe beliebige Züge für Weiß &amp; Schwarz direkt auf dem Brett, um Varianten zu testen.
          </div>
        )}

        {sandboxState.evalResult && <WdlStrip score={topScore} sideToMove={sideToMove} />}

        {/* Active Threat callout */}
        {showThreatArrow && sandboxState.threat && (
          <div
            data-testid="threat-callout"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 flex items-center gap-2 text-[11px] text-rose-100"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{sandboxState.threat.description}</span>
          </div>
        )}

        {/* Live Stockfish MultiPV 3 Engine Lines with hover-to-preview arrow */}
        <div className="space-y-1 pt-1 border-t border-white/[0.07]">
          <div className="flex items-center justify-between text-[11px] text-[#8F99B0]">
            <span className="flex items-center gap-1.5">
              {sandboxState.isEvaluating && (
                <Loader2 className="w-3 h-3 animate-spin text-cyan-300" aria-hidden="true" />
              )}
              <span>
                {sandboxState.isEvaluating
                  ? 'Stockfish berechnet Varianten…'
                  : `Live-Varianten · Tiefe ${activeDepth}`}
              </span>
            </span>
            <span className="font-mono text-[#737E94]">
              {sideToMove === 'w' ? 'Weiß am Zug' : 'Schwarz am Zug'}
            </span>
          </div>

          {activeLines.slice(0, 3).map((line) => {
            const firstUci = line.uciMoves[0];
            return (
              <button
                key={line.multipv}
                type="button"
                disabled={!firstUci || !onPlaySandboxUci}
                onMouseEnter={() => onPreviewUciChange?.(firstUci ?? null)}
                onMouseLeave={() => onPreviewUciChange?.(null)}
                onClick={() => {
                  onPreviewUciChange?.(null);
                  if (firstUci) onPlaySandboxUci?.(firstUci);
                }}
                className="w-full studio-well flex items-baseline gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left hover:border-cyan-400/40 hover:bg-cyan-500/10 transition-colors disabled:opacity-60"
                title={firstUci ? 'Hovern für Brett-Pfeil · Klicken zum Ausführen' : undefined}
              >
                <span className="font-mono tabular-nums font-semibold text-[#EDF0F7] w-11 shrink-0">
                  {formatScore(line.score, sideToMove)}
                </span>
                <span className="font-mono text-[#BAC4D8] truncate">
                  {formatLineMoves(line)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (!move) {
    return (
      <div className="px-4 py-3.5 border-b border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-sm text-[#8F99B0]">
          <span>Startstellung · Wähle einen Zug oder starte die Analyse.</span>
        </div>
        {(onEnterSandbox || onPracticeFromPosition) && (
          <div className="flex items-center gap-2 flex-wrap">
            {onEnterSandbox && (
              <button
                type="button"
                onClick={() => onEnterSandbox()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-400/40 bg-cyan-500/12 text-xs font-medium text-cyan-100 hover:bg-cyan-500/20"
              >
                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                Frei analysieren
              </button>
            )}
            {onPracticeFromPosition && (
              <button
                type="button"
                onClick={onPracticeFromPosition}
                data-testid="practice-from-pos-btn"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25"
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                Ab hier gegen Bot
              </button>
            )}
          </div>
        )}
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

  const timeSpentLabel = formatMoveTimeSpent(move.timeSpentSeconds);

  if (!analyzed) {
    return (
      <div className="px-4 py-3.5 border-b border-white/[0.08] space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-base font-semibold text-[#F4F6FC]">
                {moveLabel}
              </span>
              {timeSpentLabel && (
                <span className="inline-flex items-center gap-1 font-mono text-xs text-cyan-200/85">
                  <Clock className="w-3 h-3" aria-hidden="true" />
                  {timeSpentLabel}
                </span>
              )}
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

        {showThreatArrow && threatDetection && (
          <div
            data-testid="threat-callout"
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 flex items-center gap-2 text-[11px] text-rose-100"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{threatDetection.description}</span>
          </div>
        )}

        {(onEnterSandbox || onPracticeFromPosition) && (
          <div className="flex items-center gap-2 flex-wrap">
            {onEnterSandbox && (
              <button
                type="button"
                onClick={() => onEnterSandbox()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-cyan-400/40 bg-cyan-500/12 text-xs font-medium text-cyan-100 hover:bg-cyan-500/20"
              >
                <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                Frei analysieren
              </button>
            )}
            {onPracticeFromPosition && (
              <button
                type="button"
                onClick={onPracticeFromPosition}
                data-testid="practice-from-pos-btn"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25"
              >
                <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                Ab hier gegen Bot
              </button>
            )}
          </div>
        )}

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
                onMouseEnter={() => onPreviewUciChange?.(line.uciMoves[0] ?? null)}
                onMouseLeave={() => onPreviewUciChange?.(null)}
                className="studio-well flex items-baseline gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-default hover:border-cyan-400/40"
              >
                <span className="font-mono tabular-nums font-semibold text-[#EDF0F7] w-11 shrink-0">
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
  const coachInsight = generateCoachInsight(analyzed, coachPersona);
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
  const activeBestUci = analyzed.deepCheck?.bestMoveUci ?? analyzed.bestMoveUci;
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

  const bubbleTone: 'highlight' | 'error' | 'neutral' =
    keyCallout?.kind === 'highlight'
      ? 'highlight'
      : keyCallout?.kind === 'error'
      ? 'error'
      : 'neutral';

  const bubbleBorderClass =
    analyzed.category === 'brilliant'
      ? 'rgb-card-emerald'
      : analyzed.category === 'great'
      ? 'rgb-card-blue'
      : analyzed.category === 'excellent'
      ? 'rgb-card'
      : analyzed.category === 'mistake'
      ? 'border border-amber-400/40 bg-amber-500/10'
      : keyCallout?.kind === 'error'
      ? 'border border-rose-500/45 bg-rose-500/10'
      : 'border border-white/[0.1] bg-white/[0.03]';

  const playedDiffersFromBest = Boolean(activeBestSan) && activeBestSan !== analyzed.san;
  const bestLineScore = activeLines[0]?.score ?? analyzed.evalBefore.score;

  return (
    <div className="px-4 py-3.5 border-b border-white/[0.08] space-y-2.5">
      {/* Coach Persona Switcher + Read-Aloud Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-black/30 p-0.5 border border-white/[0.06]">
          {COACH_PERSONAS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onCoachPersonaChange?.(p.id)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                coachPersona === p.id
                  ? 'bg-indigo-500/30 text-white'
                  : 'text-[#8F99B0] hover:text-white'
              }`}
              title={`${p.name} (${p.role})`}
            >
              {p.role}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {coachInsight.highlightSquares && coachInsight.highlightSquares.length > 0 && (
            <button
              type="button"
              onMouseEnter={() =>
                onHighlightSquaresChange?.(coachInsight.highlightSquares ?? [])
              }
              onMouseLeave={() => onHighlightSquaresChange?.([])}
              onClick={() =>
                onHighlightSquaresChange?.(coachInsight.highlightSquares ?? [])
              }
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-cyan-400/35 bg-cyan-500/10 text-[10px] font-medium text-cyan-100 hover:bg-cyan-500/20"
              title="Schlüsselfelder auf dem Brett markieren"
            >
              <Eye className="w-3 h-3" aria-hidden="true" />
              Felder
            </button>
          )}
          {canSpeak && (
            <button
              type="button"
              onClick={() =>
                handleToggleSpeech(`${coachInsight.headline}. ${coachInsight.explanation}`)
              }
              aria-label={isSpeaking ? 'Vorlesen stoppen' : 'Coach-Hinweis vorlesen'}
              title={isSpeaking ? 'Stopp' : 'Coach vorlesen'}
              className={`inline-flex items-center justify-center w-6 h-6 rounded-md border transition-colors ${
                isSpeaking
                  ? 'border-cyan-400/55 bg-cyan-500/20 text-cyan-100'
                  : 'border-white/10 bg-white/[0.04] text-[#9BA6BE] hover:text-white'
              }`}
            >
              {isSpeaking ? (
                <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Virtual Coach Avatar + Speech Bubble */}
      <div
        className="flex items-start gap-2.5"
        data-testid={
          keyCallout
            ? keyCallout.kind === 'highlight'
              ? 'highlight-banner'
              : 'mistake-banner'
            : 'coach-bubble-row'
        }
      >
        <CoachAvatar persona={coachPersona} tone={bubbleTone} />

        <div
          className={`relative flex-1 min-w-0 ${bubbleBorderClass} rounded-xl px-3 py-2.5 space-y-1`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#F6F8FF] min-w-0">
              <span
                className="inline-flex items-center justify-center w-5 h-5 rounded font-mono text-[11px] font-bold shrink-0"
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
              </span>
              {keyCallout?.kind === 'highlight' && (
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
              )}
              {keyCallout?.kind === 'error' && (
                <AlertTriangle
                  className={`w-3.5 h-3.5 shrink-0 ${
                    analyzed.category === 'mistake' ? 'text-amber-300' : 'text-rose-300'
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{coachInsight.headline}</span>
            </div>
            <span className="text-[10px] font-mono text-[#A6B2C9] shrink-0">
              {coachInsight.tag}
            </span>
          </div>

          <p className="text-xs text-[#C7D2E5] leading-snug" data-testid="coach-explanation">
            {coachInsight.explanation}
          </p>

          {/* Played vs Best comparison bar when played move wasn't the top engine move */}
          {playedDiffersFromBest && activeBestSan && (
            <div
              className="mt-1.5 pt-1.5 border-t border-white/[0.08] flex items-center justify-between gap-2 text-[11px]"
              data-testid="played-vs-best"
            >
              <span className="text-[#9AA6BD] font-mono truncate">
                Gespielt: <strong className="text-[#E6ECF8]">{analyzed.san}</strong> (
                {formatScoreCompact(analyzed.evalAfter.score, analyzed.evalAfter.sideToMove)})
              </span>
              <button
                type="button"
                onMouseEnter={() => onPreviewUciChange?.(activeBestUci ?? null)}
                onMouseLeave={() => onPreviewUciChange?.(null)}
                onClick={() => onEnterSandbox?.(activeBestUci ?? undefined)}
                className="font-mono font-semibold text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0"
                title="Hovern für Pfeil · Klicken zum Ausprobieren in der Sandbox"
              >
                Bester: {activeBestSan} (
                {formatScoreCompact(bestLineScore, analyzed.evalBefore.sideToMove)})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Opponent Threat Banner when "Drohungen" arrow is active */}
      {showThreatArrow && threatDetection && (
        <div
          data-testid="threat-callout"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 flex items-center gap-2 text-[11px] text-rose-100"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
          <span className="truncate">{threatDetection.description}</span>
        </div>
      )}

      {/* Row 1: Move + Category + Time Spent + Deep Check Action */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            <span className="font-mono text-base font-semibold text-[#F4F6FC] whitespace-nowrap">
              {moveLabel}
            </span>
            <span
              className="inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap"
              style={{ color: meta.color }}
            >
              <span>{meta.label}</span>
            </span>
            {timeSpentLabel && (
              <span
                className="inline-flex items-center gap-1 font-mono text-[11px] text-cyan-200/85 whitespace-nowrap"
                data-testid="move-time-spent"
              >
                <Clock className="w-3 h-3" aria-hidden="true" />
                {timeSpentLabel}
              </span>
            )}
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

        {/* Win / Draw / Loss WDL Bar */}
        <WdlStrip score={analyzed.evalAfter.score} sideToMove={analyzed.evalAfter.sideToMove} />
      </div>

      {/* Interactive Coach Actions: Retry, Show Moves, Free Sandbox, Practice vs Bot */}
      <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
        {canRetry && (
          <button
            type="button"
            onClick={() => onStartRetry?.(analyzed.ply)}
            className="rgb-btn-primary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Nochmal versuchen
          </button>
        )}
        {canShowLine && (
          <button
            type="button"
            onClick={() => onStartShowLine?.(analyzed.ply)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/12 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/20 transition-colors"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            Folge zeigen
          </button>
        )}
        {onEnterSandbox && (
          <button
            type="button"
            onClick={() => onEnterSandbox()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 text-xs font-medium text-cyan-100 hover:bg-cyan-500/20 transition-colors"
          >
            <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
            Frei analysieren
          </button>
        )}
        {onPracticeFromPosition && (
          <button
            type="button"
            onClick={onPracticeFromPosition}
            data-testid="practice-from-pos-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-indigo-400/35 bg-indigo-500/12 text-xs font-medium text-indigo-100 hover:bg-indigo-500/22 transition-colors"
          >
            <Bot className="w-3.5 h-3.5" aria-hidden="true" />
            Ab hier gegen Bot
          </button>
        )}
      </div>

      {/* Row 2: Best alternative move & PV with hover-to-preview arrow */}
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
              (line) => {
                const firstUci = line.uciMoves[0] ?? null;
                return (
                  <button
                    key={line.multipv}
                    type="button"
                    onMouseEnter={() => onPreviewUciChange?.(firstUci)}
                    onMouseLeave={() => onPreviewUciChange?.(null)}
                    onClick={() => {
                      onPreviewUciChange?.(null);
                      if (firstUci && onEnterSandbox) {
                        onEnterSandbox(firstUci);
                      }
                    }}
                    className="w-full studio-well flex items-baseline gap-2 px-2.5 py-1.5 rounded-lg text-xs text-left hover:border-cyan-400/40 hover:bg-cyan-500/10 transition-colors"
                    title="Hovern für Pfeil-Vorschau · Klicken zum Ausprobieren"
                  >
                    <span className="font-mono tabular-nums font-semibold text-[#EDF0F7] w-11 shrink-0">
                      {formatScore(line.score, analyzed.evalBefore.sideToMove)}
                    </span>
                    <span className="font-mono text-[#BAC4D8] truncate" title={formatLineMoves(line)}>
                      {formatLineMoves(line)}
                    </span>
                  </button>
                );
              }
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

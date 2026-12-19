import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Palette,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import { Chess, type PieceSymbol } from 'chess.js';
import {
  ANALYSIS_PROFILES,
  DEEP_CHECK_CONFIG,
  type AnalysisProfileId,
  type AnalyzedMove,
  type ChessAnalysisHandle,
  type Color,
  type MoveCategory,
  type ParsedGame,
  type PositionEvaluation,
  type PvLine,
} from '../types/chess';
import { StockfishEngine } from '../engine/stockfishWorker';
import { parsePgnGame, singleUciToSan } from '../analysis/pgnParser';
import { classifyMove } from '../analysis/classifyMove';
import { calculateEpLoss } from '../analysis/expectedPoints';
import { buildLineReplaySteps, type LineReplayStep } from '../analysis/coachInsights';
import { buildGameSummary } from '../analysis/summary';
import { SAMPLE_GAMES } from '../analysis/sampleGames';
import {
  getFastForwardStepDelayMs,
  getFocusedPlies,
  getNextFocusedPly,
  getPrevFocusedPly,
  isFilteredKeyMoveCategory,
  type ReviewColorFilter,
  type ReviewFocusMode,
} from '../analysis/reviewHighlights';
import { ChessBoard } from './ChessBoard';
import { PlayableBoard } from './PlayableBoard';
import { EvaluationBar } from './EvaluationBar';
import { EvaluationChart } from './EvaluationChart';
import { MoveList } from './MoveList';
import {
  MoveDetailPanel,
  type RetryPanelState,
  type ShowLinePanelState,
} from './MoveDetailPanel';
import { AnalysisSummary } from './AnalysisSummary';
import { PgnImportPanel } from './PgnImportPanel';
import { ScoringModelSection } from './ScoringModelSection';
import { BoardThemePicker } from './BoardThemePicker';
import { getChessMoveSoundType, playChessSound } from '../utils/sound';

type ReviewSubMode =
  | { type: 'normal' }
  | {
      type: 'showLine';
      ply: number;
      startFen: string;
      steps: LineReplayStep[];
      stepIndex: number;
      isPlaying: boolean;
    }
  | {
      type: 'retry';
      ply: number;
      startFen: string;
      colorToMove: Color;
      bestMoveUci: string | null;
      bestMoveSan: string | null;
      evalBefore: PositionEvaluation;
      topLines: PvLine[];
      hintLevel: 0 | 1 | 2;
      status: 'prompt' | 'checking' | 'success' | 'almost' | 'wrong';
      triedMove: {
        uci: string;
        san: string;
        from: string;
        to: string;
        fenAfter: string;
        category: MoveCategory;
        message: string;
      } | null;
    };

interface ChessAnalysisProps {
  initialPgn?: string;
  initialProfileId?: AnalysisProfileId;
  initialColorFilter?: ReviewColorFilter;
  soundEnabled?: boolean;
}

const DEFAULT_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Main reusable Chess Analysis component.
 * Defaults to Mittel (depth 15), own-side filtered key moments (Top-Züge + Fehler/Übersehenes),
 * animated fast-forward replay between key moves, and selectable board designs.
 */
export const ChessAnalysis = forwardRef<ChessAnalysisHandle, ChessAnalysisProps>(
  function ChessAnalysis(
    {
      initialPgn = SAMPLE_GAMES[0].pgn,
      initialProfileId = 'medium',
      initialColorFilter = 'w',
      soundEnabled = true,
    },
    ref
  ) {
    const engineRef = useRef<StockfishEngine | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const fastForwardTimerRef = useRef<number | null>(null);
    const fastForwardTargetRef = useRef<number | null>(null);
    const showLineTimerRef = useRef<number | null>(null);
    const retryAbortRef = useRef<AbortController | null>(null);

    const [pgnText, setPgnText] = useState(initialPgn);
    const [profileId, setProfileId] = useState<AnalysisProfileId>(initialProfileId);
    const [colorFilter, setColorFilter] = useState<ReviewColorFilter>(initialColorFilter);
    const [focusMode, setFocusMode] = useState<ReviewFocusMode>('filtered');
    const [boardThemeMenuOpen, setBoardThemeMenuOpen] = useState(false);
    const [fastForwardTarget, setFastForwardTarget] = useState<number | null>(null);
    const [fastForwardAnimMs, setFastForwardAnimMs] = useState<number>(185);
    const [reviewSubMode, setReviewSubMode] = useState<ReviewSubMode>({ type: 'normal' });

    const [game, setGame] = useState<ParsedGame | null>(() => {
      try {
        return parsePgnGame(initialPgn);
      } catch {
        return null;
      }
    });
    const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
    const [currentPly, setCurrentPly] = useState<number>(-1);
    const [flipped, setFlipped] = useState(initialColorFilter === 'b');
    const [showBestMoveArrow, setShowBestMoveArrow] = useState(true);

    const [isAnalyzing, setIsAnalyzing] = useState(false);
    const [progress, setProgress] = useState<{
      done: number;
      total: number;
      currentMoveLabel?: string;
    }>({ done: 0, total: 0 });
    const [error, setError] = useState<string | null>(null);

    const [deepCheckingPly, setDeepCheckingPly] = useState<number | null>(null);
    const [deepCheckError, setDeepCheckError] = useState<string | null>(null);
    const [standaloneDeepChecks, setStandaloneDeepChecks] = useState<
      Record<
        number,
        {
          depth: number;
          lines: PositionEvaluation['lines'];
          bestMoveUci: string | null;
          bestMoveSan: string | null;
          sideToMove: 'w' | 'b';
        }
      >
    >({});

    const colorFilterRef = useRef<ReviewColorFilter>(colorFilter);
    colorFilterRef.current = colorFilter;
    const focusModeRef = useRef<ReviewFocusMode>(focusMode);
    focusModeRef.current = focusMode;
    const soundEnabledRef = useRef<boolean>(soundEnabled);
    soundEnabledRef.current = soundEnabled;
    const currentPlyRef = useRef<number>(-1);

    const getEngine = useCallback(() => {
      if (!engineRef.current) {
        engineRef.current = new StockfishEngine();
      }
      return engineRef.current;
    }, []);

    const clearSubMode = useCallback(() => {
      if (showLineTimerRef.current !== null) {
        window.clearTimeout(showLineTimerRef.current);
        showLineTimerRef.current = null;
      }
      retryAbortRef.current?.abort();
      retryAbortRef.current = null;
      setReviewSubMode((prev) => (prev.type === 'normal' ? prev : { type: 'normal' }));
    }, []);

    const clearFastForward = useCallback(() => {
      if (fastForwardTimerRef.current !== null) {
        window.clearTimeout(fastForwardTimerRef.current);
        fastForwardTimerRef.current = null;
      }
      fastForwardTargetRef.current = null;
      setFastForwardTarget(null);
    }, []);

    useEffect(() => {
      return () => {
        clearFastForward();
        clearSubMode();
        abortControllerRef.current?.abort();
        engineRef.current?.terminate();
        engineRef.current = null;
      };
    }, [clearFastForward, clearSubMode]);

    const cancelAnalysis = useCallback(() => {
      clearFastForward();
      clearSubMode();
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      engineRef.current?.stop();
      setIsAnalyzing(false);
    }, [clearFastForward, clearSubMode]);

    const loadPGN = useCallback(
      (pgnString: string): boolean => {
        cancelAnalysis();
        setError(null);
        setDeepCheckError(null);
        setPgnText(pgnString);
        try {
          const parsed = parsePgnGame(pgnString);
          setGame(parsed);
          setAnalyzedMoves([]);
          setStandaloneDeepChecks({});
          setCurrentPly(-1);
          setProgress({ done: 0, total: parsed.moves.length });
          return true;
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Ungültige PGN.');
          return false;
        }
      },
      [cancelAnalysis]
    );

    const runAnalysisForGame = useCallback(
      async (
        parsed: ParsedGame,
        targetProfileId: AnalysisProfileId,
        activeColorFilter: ReviewColorFilter
      ) => {
        cancelAnalysis();
        setError(null);
        setDeepCheckError(null);

        const profile =
          ANALYSIS_PROFILES.find((p) => p.id === targetProfileId) ??
          ANALYSIS_PROFILES[0];

        const controller = new AbortController();
        abortControllerRef.current = controller;

        setGame(parsed);
        setAnalyzedMoves([]);
        setStandaloneDeepChecks({});
        setCurrentPly(-1);
        setIsAnalyzing(true);
        setProgress({
          done: 0,
          total: parsed.moves.length,
          currentMoveLabel: 'Startstellung',
        });

        try {
          const engine = getEngine();
          await engine.init();

          const evalCache = new Map<string, PositionEvaluation>();
          const getEval = async (fen: string): Promise<PositionEvaluation> => {
            const cached = evalCache.get(fen);
            if (cached) return cached;
            const res = await engine.analyzePosition(fen, {
              depth: profile.depth,
              movetimeMs: profile.movetimeMs,
              multiPv: 2,
              signal: controller.signal,
            });
            evalCache.set(fen, res);
            return res;
          };

          const results: AnalyzedMove[] = [];
          let evalBefore = await getEval(parsed.initialFen);

          for (let i = 0; i < parsed.moves.length; i++) {
            if (controller.signal.aborted) break;
            const move = parsed.moves[i];

            setProgress({
              done: i,
              total: parsed.moves.length,
              currentMoveLabel: `${move.moveNumber}.${move.color === 'b' ? '..' : ''} ${move.san}`,
            });

            const evalAfter = await getEval(move.fenAfter);
            const prevAnalyzed = results[results.length - 1];
            const prevWasError =
              prevAnalyzed !== undefined &&
              (prevAnalyzed.category === 'mistake' ||
                prevAnalyzed.category === 'blunder' ||
                prevAnalyzed.category === 'inaccuracy');

            const classification = classifyMove({
              move,
              evalBefore,
              evalAfter,
              inOpeningBook: Boolean(move.openingName),
              previousMoveEpLoss: prevAnalyzed?.epLoss ?? 0,
              previousMoveWasError: prevWasError,
            });

            const bestMoveUci = evalBefore.bestMoveUci;
            const bestMoveSan = singleUciToSan(move.fenBefore, bestMoveUci);

            const flip = move.color === 'w' ? 1 : -1;
            const cpDeltaForMover =
              evalBefore.score.cp !== null && evalAfter.score.cp !== null
                ? ((evalAfter.score.cp - evalBefore.score.cp) * flip) / 100
                : null;

            const analyzed: AnalyzedMove = {
              ...move,
              evalBefore,
              evalAfter,
              whiteEpBefore: classification.whiteEpBefore,
              whiteEpAfter: classification.whiteEpAfter,
              epLoss: classification.epLoss,
              cpDeltaForMover,
              category: classification.category,
              bestMoveUci,
              bestMoveSan,
              topLines: evalBefore.lines,
            };

            results.push(analyzed);
            setAnalyzedMoves([...results]);
            setProgress({
              done: i + 1,
              total: parsed.moves.length,
              currentMoveLabel: `${move.moveNumber}.${move.color === 'b' ? '..' : ''} ${move.san}`,
            });

            evalBefore = evalAfter;
          }

          if (!controller.signal.aborted && results.length > 0) {
            const firstFocused = getFocusedPlies(
              results,
              activeColorFilter,
              focusModeRef.current
            )[0];
            setCurrentPly((prev) =>
              prev === -1 ? (firstFocused ?? 0) : prev
            );
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          setError(
            err instanceof Error
              ? err.message
              : 'Fehler bei der Stockfish-Analyse.'
          );
        } finally {
          if (abortControllerRef.current === controller) {
            abortControllerRef.current = null;
          }
          setIsAnalyzing(false);
        }
      },
      [cancelAnalysis, getEngine]
    );

    const loadAndAnalyzePGN = useCallback(
      async (
        pgnString: string,
        overrideProfileId?: AnalysisProfileId,
        overrideColorFilter?: Color | 'all'
      ) => {
        setPgnText(pgnString);
        setError(null);
        let parsed: ParsedGame;
        try {
          parsed = parsePgnGame(pgnString);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Ungültige PGN.');
          return;
        }
        const targetProfile = overrideProfileId ?? profileId;
        if (overrideProfileId) {
          setProfileId(overrideProfileId);
        }
        const effectiveFilter = overrideColorFilter ?? colorFilterRef.current;
        if (overrideColorFilter) {
          setColorFilter(overrideColorFilter);
          if (overrideColorFilter === 'b') {
            setFlipped(true);
          } else if (overrideColorFilter === 'w') {
            setFlipped(false);
          }
        }
        await runAnalysisForGame(parsed, targetProfile, effectiveFilter);
      },
      [profileId, runAnalysisForGame]
    );

    const handleDeepCheck = useCallback(
      async (ply: number) => {
        if (!game) return;
        const move = game.moves[ply];
        if (!move) return;

        setDeepCheckError(null);
        setDeepCheckingPly(ply);
        try {
          const engine = getEngine();
          const result = await engine.analyzePosition(move.fenBefore, {
            depth: DEEP_CHECK_CONFIG.depth,
            movetimeMs: DEEP_CHECK_CONFIG.movetimeMs,
            multiPv: DEEP_CHECK_CONFIG.multiPv,
          });
          const bestMoveSan = singleUciToSan(move.fenBefore, result.bestMoveUci);

          setStandaloneDeepChecks((prev) => ({
            ...prev,
            [ply]: {
              depth: result.depth,
              lines: result.lines,
              bestMoveUci: result.bestMoveUci,
              bestMoveSan,
              sideToMove: result.sideToMove,
            },
          }));

          setAnalyzedMoves((prev) =>
            prev.map((m) =>
              m.ply === ply
                ? {
                    ...m,
                    deepCheck: {
                      depth: result.depth,
                      lines: result.lines,
                      bestMoveUci: result.bestMoveUci,
                      bestMoveSan,
                      analyzedAt: Date.now(),
                    },
                  }
                : m
            )
          );
        } catch (err) {
          setDeepCheckError(
            err instanceof Error
              ? err.message
              : 'Tiefe Prüfung konnte nicht abgeschlossen werden.'
          );
        } finally {
          setDeepCheckingPly(null);
        }
      },
      [game, getEngine]
    );

    currentPlyRef.current = currentPly;

    const playMoveSoundForPly = useCallback(
      (ply: number) => {
        if (!game || ply < 0) return;
        const m = game.moves[ply];
        if (!m) return;
        playChessSound(getChessMoveSoundType(m), soundEnabledRef.current);
      },
      [game]
    );

    const goToPly = useCallback(
      (ply: number) => {
        clearFastForward();
        clearSubMode();
        if (!game) {
          setCurrentPly(-1);
          return;
        }
        const clamped = Math.max(-1, Math.min(game.moves.length - 1, ply));
        if (clamped >= 0 && clamped !== currentPlyRef.current) {
          playMoveSoundForPly(clamped);
        }
        setCurrentPly(clamped);
      },
      [clearFastForward, clearSubMode, game, playMoveSoundForPly]
    );

    const navigateWithFastForward = useCallback(
      (targetPly: number) => {
        clearSubMode();
        if (!game) return;
        const clampedTarget = Math.max(-1, Math.min(game.moves.length - 1, targetPly));

        // Clicking again mid-replay jumps straight to the target move
        if (fastForwardTargetRef.current !== null) {
          const skipTo = Math.max(-1, Math.min(game.moves.length - 1, fastForwardTargetRef.current));
          clearFastForward();
          if (skipTo >= 0 && skipTo !== currentPlyRef.current) {
            playMoveSoundForPly(skipTo);
          }
          setCurrentPly(skipTo);
          return;
        }

        const totalSteps = clampedTarget - currentPly;
        if (totalSteps <= 1) {
          clearFastForward();
          if (clampedTarget >= 0 && clampedTarget !== currentPlyRef.current) {
            playMoveSoundForPly(clampedTarget);
          }
          setCurrentPly(clampedTarget);
          return;
        }

        const stepDelayMs = getFastForwardStepDelayMs(totalSteps);
        const stepAnimMs = Math.min(165, Math.max(45, stepDelayMs - 30));
        clearFastForward();
        fastForwardTargetRef.current = clampedTarget;
        setFastForwardTarget(clampedTarget);
        setFastForwardAnimMs(stepAnimMs);

        const advanceStep = (nextPly: number) => {
          playMoveSoundForPly(nextPly);
          setCurrentPly(nextPly);
          if (nextPly >= clampedTarget || fastForwardTargetRef.current !== clampedTarget) {
            fastForwardTimerRef.current = null;
            fastForwardTargetRef.current = null;
            setFastForwardTarget(null);
            return;
          }
          fastForwardTimerRef.current = window.setTimeout(() => {
            advanceStep(nextPly + 1);
          }, stepDelayMs);
        };

        advanceStep(currentPly + 1);
      },
      [clearFastForward, clearSubMode, currentPly, game, playMoveSoundForPly]
    );

    // Automated Show-Line playback loop
    useEffect(() => {
      if (reviewSubMode.type !== 'showLine' || !reviewSubMode.isPlaying) {
        return;
      }
      if (reviewSubMode.stepIndex >= reviewSubMode.steps.length - 1) {
        setReviewSubMode((prev) =>
          prev.type === 'showLine' ? { ...prev, isPlaying: false } : prev
        );
        return;
      }

      const delay = reviewSubMode.stepIndex === -1 ? 260 : 680;
      const timer = window.setTimeout(() => {
        setReviewSubMode((prev) => {
          if (prev.type !== 'showLine' || !prev.isPlaying) return prev;
          const nextIdx = prev.stepIndex + 1;
          if (nextIdx >= prev.steps.length) {
            return { ...prev, isPlaying: false };
          }
          const step = prev.steps[nextIdx];
          if (step) {
            playChessSound(getChessMoveSoundType(step), soundEnabledRef.current);
          }
          const reachedEnd = nextIdx >= prev.steps.length - 1;
          return {
            ...prev,
            stepIndex: nextIdx,
            isPlaying: !reachedEnd,
          };
        });
      }, delay);

      showLineTimerRef.current = timer;
      return () => {
        window.clearTimeout(timer);
        if (showLineTimerRef.current === timer) {
          showLineTimerRef.current = null;
        }
      };
    }, [reviewSubMode]);

    const handleStartShowLine = useCallback(
      (ply: number) => {
        const analyzed = analyzedMoves.find((m) => m.ply === ply);
        if (!analyzed) return;
        const topLine = analyzed.deepCheck?.lines[0] ?? analyzed.topLines[0];
        const steps = buildLineReplaySteps(analyzed.fenBefore, topLine, 8);
        if (steps.length === 0) return;

        clearFastForward();
        clearSubMode();
        setCurrentPly(ply);
        setReviewSubMode({
          type: 'showLine',
          ply,
          startFen: analyzed.fenBefore,
          steps,
          stepIndex: -1,
          isPlaying: true,
        });
      },
      [analyzedMoves, clearFastForward, clearSubMode]
    );

    const handleStepShowLine = useCallback((targetIdx: number) => {
      setReviewSubMode((prev) => {
        if (prev.type !== 'showLine') return prev;
        const clamped = Math.max(-1, Math.min(prev.steps.length - 1, targetIdx));
        if (clamped >= 0 && clamped !== prev.stepIndex) {
          const step = prev.steps[clamped];
          if (step) {
            playChessSound(getChessMoveSoundType(step), soundEnabledRef.current);
          }
        }
        return {
          ...prev,
          stepIndex: clamped,
          isPlaying: false,
        };
      });
    }, []);

    const handleToggleShowLinePlay = useCallback(() => {
      setReviewSubMode((prev) => {
        if (prev.type !== 'showLine') return prev;
        if (!prev.isPlaying && prev.stepIndex >= prev.steps.length - 1) {
          return { ...prev, stepIndex: -1, isPlaying: true };
        }
        return { ...prev, isPlaying: !prev.isPlaying };
      });
    }, []);

    const handleStartRetry = useCallback(
      (ply: number) => {
        const analyzed = analyzedMoves.find((m) => m.ply === ply);
        if (!analyzed) return;

        clearFastForward();
        clearSubMode();
        setCurrentPly(ply);
        setReviewSubMode({
          type: 'retry',
          ply,
          startFen: analyzed.fenBefore,
          colorToMove: analyzed.color,
          bestMoveUci: analyzed.deepCheck?.bestMoveUci ?? analyzed.bestMoveUci,
          bestMoveSan: analyzed.deepCheck?.bestMoveSan ?? analyzed.bestMoveSan,
          evalBefore: analyzed.evalBefore,
          topLines: analyzed.deepCheck?.lines ?? analyzed.topLines,
          hintLevel: 0,
          status: 'prompt',
          triedMove: null,
        });
      },
      [analyzedMoves, clearFastForward, clearSubMode]
    );

    const handleResetRetry = useCallback(() => {
      retryAbortRef.current?.abort();
      retryAbortRef.current = null;
      setReviewSubMode((prev) => {
        if (prev.type !== 'retry') return prev;
        return {
          ...prev,
          status: 'prompt',
          triedMove: null,
        };
      });
    }, []);

    const handleHintRetry = useCallback(() => {
      setReviewSubMode((prev) => {
        if (prev.type !== 'retry') return prev;
        const nextHint = (prev.hintLevel < 2 ? prev.hintLevel + 1 : 2) as 0 | 1 | 2;
        return { ...prev, hintLevel: nextHint };
      });
    }, []);

    const handleRetryMove = useCallback(
      async (from: string, to: string, promotion?: PieceSymbol) => {
        if (reviewSubMode.type !== 'retry' || reviewSubMode.triedMove !== null) {
          return;
        }
        const retrySnapshot = reviewSubMode;
        const chess = new Chess(retrySnapshot.startFen);
        let executed;
        try {
          executed = chess.move({ from, to, promotion });
        } catch {
          return;
        }
        if (!executed) return;

        playChessSound(getChessMoveSoundType(executed), soundEnabledRef.current);

        const uci = `${executed.from}${executed.to}${executed.promotion ?? ''}`;
        const fenAfter = chess.fen();

        // Fast exact check against engine top recommendation
        if (retrySnapshot.bestMoveUci && uci === retrySnapshot.bestMoveUci) {
          setReviewSubMode((prev) =>
            prev.type === 'retry' && prev.ply === retrySnapshot.ply
              ? {
                  ...prev,
                  status: 'success',
                  triedMove: {
                    uci,
                    san: executed.san,
                    from: executed.from,
                    to: executed.to,
                    fenAfter,
                    category: 'best',
                    message: 'Stark gefunden! Das ist der beste Zug in dieser Stellung.',
                  },
                }
              : prev
          );
          return;
        }

        // Fast check against cached MultiPV lines
        const matchedLine = retrySnapshot.topLines.find((l) => l.uciMoves[0] === uci);
        if (matchedLine) {
          const epLoss = calculateEpLoss(
            retrySnapshot.evalBefore.whiteEp,
            matchedLine.whiteEp,
            retrySnapshot.colorToMove
          );
          if (epLoss <= 0.025) {
            setReviewSubMode((prev) =>
              prev.type === 'retry' && prev.ply === retrySnapshot.ply
                ? {
                    ...prev,
                    status: 'success',
                    triedMove: {
                      uci,
                      san: executed.san,
                      from: executed.from,
                      to: executed.to,
                      fenAfter,
                      category: 'excellent',
                      message: 'Ausgezeichneter Zug! Damit hältst du den vollen Vorteil.',
                    },
                  }
                : prev
            );
            return;
          }
        }

        // Otherwise ask Stockfish quickly for the candidate move
        const controller = new AbortController();
        retryAbortRef.current?.abort();
        retryAbortRef.current = controller;

        setReviewSubMode((prev) =>
          prev.type === 'retry' && prev.ply === retrySnapshot.ply
            ? {
                ...prev,
                status: 'checking',
                triedMove: {
                  uci,
                  san: executed.san,
                  from: executed.from,
                  to: executed.to,
                  fenAfter,
                  category: 'good',
                  message: 'Wird geprüft…',
                },
              }
            : prev
        );

        try {
          const engine = getEngine();
          await engine.init();
          const evalAfter = await engine.analyzePosition(fenAfter, {
            depth: 12,
            movetimeMs: 420,
            multiPv: 1,
            signal: controller.signal,
          });
          if (controller.signal.aborted) return;

          const parsedCandidate = {
            ply: retrySnapshot.ply,
            moveNumber: Math.floor(retrySnapshot.ply / 2) + 1,
            color: retrySnapshot.colorToMove,
            san: executed.san,
            uci,
            from: executed.from,
            to: executed.to,
            promotion: executed.promotion,
            fenBefore: retrySnapshot.startFen,
            fenAfter,
            legalMovesCount: new Chess(retrySnapshot.startFen).moves().length,
            captured: executed.captured,
            piece: executed.piece,
            flags: executed.flags,
          };

          const classification = classifyMove({
            move: parsedCandidate,
            evalBefore: retrySnapshot.evalBefore,
            evalAfter,
            inOpeningBook: false,
          });

          const status: 'success' | 'almost' | 'wrong' =
            classification.category === 'brilliant' ||
            classification.category === 'great' ||
            classification.category === 'best' ||
            classification.category === 'excellent'
              ? 'success'
              : classification.category === 'good'
              ? 'almost'
              : 'wrong';

          const message =
            status === 'success'
              ? 'Sehr stark! Dein Zug spielt ganz vorne mit.'
              : status === 'almost'
              ? `Solider Zug, aber ${retrySnapshot.bestMoveSan ?? 'ein anderer Zug'} ist noch stärker.`
              : 'Dieser Zug gibt noch zu viel Vorteil ab – versuche es erneut oder nutze einen Tipp.';

          setReviewSubMode((prev) =>
            prev.type === 'retry' && prev.ply === retrySnapshot.ply
              ? {
                  ...prev,
                  status,
                  triedMove: {
                    uci,
                    san: executed.san,
                    from: executed.from,
                    to: executed.to,
                    fenAfter,
                    category: classification.category,
                    message,
                  },
                }
              : prev
          );
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setReviewSubMode((prev) =>
            prev.type === 'retry' && prev.ply === retrySnapshot.ply
              ? {
                  ...prev,
                  status: 'wrong',
                  triedMove: {
                    uci,
                    san: executed.san,
                    from: executed.from,
                    to: executed.to,
                    fenAfter,
                    category: 'mistake',
                    message: 'Konnte nicht abschließend bewertet werden – versuche es erneut.',
                  },
                }
              : prev
          );
        } finally {
          if (retryAbortRef.current === controller) {
            retryAbortRef.current = null;
          }
        }
      },
      [getEngine, reviewSubMode]
    );

    const flipBoard = useCallback(() => {
      setFlipped((f) => !f);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        loadAndAnalyzePGN,
        loadPGN,
        cancelAnalysis,
        goToPly,
        flipBoard,
      }),
      [loadAndAnalyzePGN, loadPGN, cancelAnalysis, goToPly, flipBoard]
    );

    // Focused plies matching own-color & review focus mode
    const focusedPlies = useMemo(
      () => getFocusedPlies(analyzedMoves, colorFilter, focusMode),
      [analyzedMoves, colorFilter, focusMode]
    );

    const activeHighlightIdx = useMemo(() => {
      if (focusedPlies.length === 0) return -1;
      return focusedPlies.indexOf(currentPly);
    }, [focusedPlies, currentPly]);

    const nextFocusedPly = useMemo(
      () => getNextFocusedPly(focusedPlies, currentPly),
      [focusedPlies, currentPly]
    );
    const prevFocusedPly = useMemo(
      () => getPrevFocusedPly(focusedPlies, currentPly),
      [focusedPlies, currentPly]
    );

    // Keyboard shortcuts (ArrowLeft, ArrowRight, Home, End, Escape, F to flip)
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'TEXTAREA' ||
            target.tagName === 'INPUT' ||
            target.isContentEditable)
        ) {
          return;
        }
        if (e.key === 'Escape' && reviewSubMode.type !== 'normal') {
          e.preventDefault();
          clearSubMode();
          return;
        }
        if (reviewSubMode.type === 'showLine') {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handleStepShowLine(reviewSubMode.stepIndex - 1);
            return;
          }
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            handleStepShowLine(reviewSubMode.stepIndex + 1);
            return;
          }
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (
            focusModeRef.current !== 'all' &&
            analyzedMoves.length > 0 &&
            focusedPlies.length > 0
          ) {
            const prev = getPrevFocusedPly(focusedPlies, currentPly);
            if (prev !== null) {
              goToPly(prev);
              return;
            }
          }
          goToPly(currentPly - 1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (
            focusModeRef.current !== 'all' &&
            analyzedMoves.length > 0 &&
            focusedPlies.length > 0
          ) {
            const next = getNextFocusedPly(focusedPlies, currentPly);
            if (next !== null) {
              navigateWithFastForward(next);
              return;
            }
          }
          goToPly(currentPly + 1);
        } else if (e.key === 'Home') {
          e.preventDefault();
          goToPly(-1);
        } else if (e.key === 'End') {
          e.preventDefault();
          if (game) goToPly(game.moves.length - 1);
        } else if (e.key === 'f' || e.key === 'F') {
          setFlipped((f) => !f);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [
      game,
      analyzedMoves.length,
      focusedPlies,
      currentPly,
      reviewSubMode,
      clearSubMode,
      handleStepShowLine,
      goToPly,
      navigateWithFastForward,
    ]);

    const currentMove =
      game && currentPly >= 0 ? game.moves[currentPly] ?? null : null;
    const currentAnalyzed =
      currentPly >= 0
        ? analyzedMoves.find((m) => m.ply === currentPly) ?? null
        : null;

    const currentFen =
      currentMove?.fenAfter ?? game?.initialFen ?? DEFAULT_START_FEN;

    const evalBarScore = currentAnalyzed
      ? currentAnalyzed.evalAfter.score
      : analyzedMoves[0]?.evalBefore.score ?? { cp: 0, mate: null };
    const evalBarSide = currentAnalyzed
      ? currentAnalyzed.evalAfter.sideToMove
      : analyzedMoves[0]?.evalBefore.sideToMove ?? 'w';

    const standaloneDeep = currentPly >= 0 ? standaloneDeepChecks[currentPly] ?? null : null;
    const bestMoveArrowUci =
      currentAnalyzed?.deepCheck?.bestMoveUci ??
      standaloneDeep?.bestMoveUci ??
      currentAnalyzed?.bestMoveUci ??
      null;

    const summary = useMemo(() => {
      if (analyzedMoves.length === 0) return null;
      return buildGameSummary(analyzedMoves, game?.headers);
    }, [analyzedMoves, game?.headers]);

    const displayFen =
      reviewSubMode.type === 'retry'
        ? reviewSubMode.triedMove?.fenAfter ?? reviewSubMode.startFen
        : reviewSubMode.type === 'showLine'
        ? reviewSubMode.stepIndex >= 0
          ? reviewSubMode.steps[reviewSubMode.stepIndex]?.fenAfter ?? reviewSubMode.startFen
          : reviewSubMode.startFen
        : currentFen;

    const displayLastMove =
      reviewSubMode.type === 'retry'
        ? reviewSubMode.triedMove
          ? { from: reviewSubMode.triedMove.from, to: reviewSubMode.triedMove.to }
          : null
        : reviewSubMode.type === 'showLine'
        ? reviewSubMode.stepIndex >= 0 && reviewSubMode.steps[reviewSubMode.stepIndex]
          ? {
              from: reviewSubMode.steps[reviewSubMode.stepIndex].from,
              to: reviewSubMode.steps[reviewSubMode.stepIndex].to,
            }
          : null
        : currentMove
        ? { from: currentMove.from, to: currentMove.to }
        : null;

    const retryPanelState: RetryPanelState | null =
      reviewSubMode.type === 'retry'
        ? {
            ply: reviewSubMode.ply,
            bestMoveSan: reviewSubMode.bestMoveSan,
            hintLevel: reviewSubMode.hintLevel,
            status: reviewSubMode.status,
            triedMove: reviewSubMode.triedMove
              ? {
                  san: reviewSubMode.triedMove.san,
                  category: reviewSubMode.triedMove.category,
                  message: reviewSubMode.triedMove.message,
                }
              : null,
          }
        : null;

    const showLinePanelState: ShowLinePanelState | null =
      reviewSubMode.type === 'showLine'
        ? {
            ply: reviewSubMode.ply,
            steps: reviewSubMode.steps,
            stepIndex: reviewSubMode.stepIndex,
            isPlaying: reviewSubMode.isPlaying,
          }
        : null;

    const topPlayerName = flipped
      ? game?.headers.White ?? 'Weiß'
      : game?.headers.Black ?? 'Schwarz';
    const topPlayerElo = flipped
      ? game?.headers.WhiteElo
      : game?.headers.BlackElo;
    const bottomPlayerName = flipped
      ? game?.headers.Black ?? 'Schwarz'
      : game?.headers.White ?? 'Weiß';
    const bottomPlayerElo = flipped
      ? game?.headers.BlackElo
      : game?.headers.WhiteElo;

    const maxPly = game ? game.moves.length - 1 : -1;
    const colorScopeLabel =
      colorFilter === 'w' ? 'Weiß' : colorFilter === 'b' ? 'Schwarz' : 'Beide';

    const handleNextAction = () => {
      if (focusMode !== 'all' && focusedPlies.length > 0 && nextFocusedPly !== null) {
        navigateWithFastForward(nextFocusedPly);
      } else {
        goToPly(currentPly + 1);
      }
    };

    const handlePrevAction = () => {
      if (focusMode !== 'all' && focusedPlies.length > 0 && prevFocusedPly !== null) {
        goToPly(prevFocusedPly);
      } else {
        goToPly(currentPly - 1);
      }
    };

    return (
      <div className="space-y-8">
        {/* Main Analysis Workspace */}
        <section
          id="analyse"
          aria-label="Schachbrett und Analyse-Werkzeug"
          className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px] gap-6 items-start"
        >
          {/* Left column: Players + Eval Bar + Chessboard + Highlight Stepper + Controls */}
          <div className="w-full max-w-[640px] mx-auto lg:mx-0 space-y-2.5">
            {/* Top player bar */}
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-block w-3 h-3 rounded-sm border border-white/20 shrink-0 ${
                    flipped ? 'bg-[#F0EFEA]' : 'bg-[#171B26]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#EDF0F7] truncate">
                  {topPlayerName}
                </span>
                {topPlayerElo && (
                  <span className="font-mono text-xs text-[#808BA4]">
                    {topPlayerElo}
                  </span>
                )}
              </div>
              {game?.openingName && (
                <span className="text-xs text-[#8F99B0] truncate max-w-[240px]">
                  {game.openingName}
                </span>
              )}
            </div>

            {/* Eval Bar + Board */}
            <div className="flex items-stretch gap-2.5">
              <EvaluationBar
                score={evalBarScore}
                sideToMove={evalBarSide}
                flipped={flipped}
              />
              <div className="flex-1 min-w-0">
                {reviewSubMode.type === 'retry' ? (
                  <PlayableBoard
                    fen={displayFen}
                    flipped={flipped}
                    movableColor={
                      reviewSubMode.triedMove === null && reviewSubMode.status !== 'checking'
                        ? reviewSubMode.colorToMove
                        : null
                    }
                    lastMove={displayLastMove}
                    bestMoveUci={reviewSubMode.bestMoveUci}
                    showBestMoveArrow={reviewSubMode.hintLevel >= 2}
                    hintSquare={
                      reviewSubMode.hintLevel === 1 && reviewSubMode.bestMoveUci
                        ? reviewSubMode.bestMoveUci.slice(0, 2)
                        : null
                    }
                    moveBadgeCategory={reviewSubMode.triedMove?.category ?? null}
                    moveBadgeSquare={reviewSubMode.triedMove?.to ?? null}
                    onMove={(f, t, p) => void handleRetryMove(f, t, p)}
                  />
                ) : (
                  <ChessBoard
                    fen={displayFen}
                    flipped={flipped}
                    lastMove={displayLastMove}
                    bestMoveUci={reviewSubMode.type === 'showLine' ? null : bestMoveArrowUci}
                    showBestMoveArrow={
                      reviewSubMode.type === 'normal' && showBestMoveArrow
                    }
                    moveCategory={
                      reviewSubMode.type === 'showLine'
                        ? reviewSubMode.stepIndex === 0
                          ? 'best'
                          : null
                        : currentAnalyzed?.category ?? null
                    }
                    moveBadgeSquare={
                      reviewSubMode.type === 'showLine'
                        ? reviewSubMode.stepIndex === 0
                          ? reviewSubMode.steps[0]?.to ?? null
                          : null
                        : currentAnalyzed?.to ?? null
                    }
                    highlightStrongMove={
                      reviewSubMode.type === 'showLine'
                        ? reviewSubMode.stepIndex === 0
                        : isFilteredKeyMoveCategory(currentAnalyzed?.category)
                    }
                    animationDurationMs={fastForwardTarget !== null ? fastForwardAnimMs : 185}
                  />
                )}
              </div>
            </div>

            {/* Bottom player bar */}
            <div className="flex items-center justify-between gap-3 px-1 pt-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-block w-3 h-3 rounded-sm border border-white/20 shrink-0 ${
                    flipped ? 'bg-[#171B26]' : 'bg-[#F0EFEA]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#EDF0F7] truncate">
                  {bottomPlayerName}
                </span>
                {bottomPlayerElo && (
                  <span className="font-mono text-xs text-[#808BA4]">
                    {bottomPlayerElo}
                  </span>
                )}
              </div>
              {game?.headers.Result && (
                <span className="font-mono text-xs text-[#8F99B0]">
                  Ergebnis {game.headers.Result}
                </span>
              )}
            </div>

            {/* Chess.com-style Filtered Key Moments Stepper with Animated Fast-Forward */}
            {analyzedMoves.length > 0 && (
              <div
                className="rgb-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                data-testid="highlight-stepper"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
                  <div className="text-xs sm:text-sm font-medium text-[#F4F6FC] truncate">
                    {fastForwardTarget !== null ? (
                      <span className="text-cyan-200">
                        Schnelldurchlauf… Zug{' '}
                        <span className="font-mono">
                          {currentMove ? `${currentMove.moveNumber}${currentMove.color === 'b' ? '…' : '.'} ${currentMove.san}` : 'Start'}
                        </span>
                      </span>
                    ) : focusedPlies.length > 0 ? (
                      <>
                        {focusMode === 'filtered' ? 'Top-Zug / Fehler' : 'Zug'}{' '}
                        <span className="font-mono text-cyan-300">
                          {activeHighlightIdx >= 0 ? activeHighlightIdx + 1 : 0} / {focusedPlies.length}
                        </span>{' '}
                        <span className="text-[#8F99B0]">({colorScopeLabel})</span>
                      </>
                    ) : (
                      <span className="text-[#B8C4D9]">
                        Keine Top-Züge oder Fehler für {colorScopeLabel}
                      </span>
                    )}
                  </div>
                </div>

                {focusedPlies.length > 0 ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => prevFocusedPly !== null && goToPly(prevFocusedPly)}
                      disabled={prevFocusedPly === null && fastForwardTarget === null}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#DCE3F0] hover:bg-white/[0.08] disabled:opacity-40 transition-colors"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      Zurück
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        fastForwardTarget !== null
                          ? goToPly(fastForwardTarget)
                          : nextFocusedPly !== null
                          ? navigateWithFastForward(nextFocusedPly)
                          : goToPly(focusedPlies[0])
                      }
                      className="rgb-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
                    >
                      <span>
                        {fastForwardTarget !== null
                          ? 'Sofort hin'
                          : nextFocusedPly !== null
                          ? focusMode === 'filtered'
                            ? 'Nächster Moment'
                            : 'Nächster'
                          : 'Zum ersten'}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      clearFastForward();
                      setFocusMode('all');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 text-xs font-medium text-indigo-100 hover:bg-indigo-500/25 transition-colors shrink-0"
                  >
                    Alle Züge anzeigen
                  </button>
                )}
              </div>
            )}

            {/* Move navigation & board design toolbar */}
            <div className="relative flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => goToPly(-1)}
                  disabled={currentPly <= -1}
                  aria-label="Anfang der Partie"
                  title="Anfang (Pos1)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/10 bg-white/[0.04] text-[#D8E0F0] hover:bg-white/[0.08] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handlePrevAction}
                  disabled={currentPly <= -1}
                  aria-label="Zurück"
                  title="Zurück (←)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/10 bg-white/[0.04] text-[#D8E0F0] hover:bg-white/[0.08] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextAction}
                  disabled={currentPly >= maxPly && nextFocusedPly === null}
                  aria-label="Vorwärts"
                  title="Vorwärts (→)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/10 bg-white/[0.04] text-[#D8E0F0] hover:bg-white/[0.08] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => goToPly(maxPly)}
                  disabled={currentPly >= maxPly}
                  aria-label="Ende der Partie"
                  title="Ende (Ende)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-lg border border-white/10 bg-white/[0.04] text-[#D8E0F0] hover:bg-white/[0.08] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowBestMoveArrow((v) => !v)}
                  aria-pressed={showBestMoveArrow}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    showBestMoveArrow
                      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-100'
                      : 'border-white/10 bg-white/[0.04] text-[#98A3BA] hover:text-white'
                  }`}
                >
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  Bester Zug
                </button>
                <button
                  type="button"
                  onClick={flipBoard}
                  aria-label="Brett drehen"
                  title="Brett drehen (F)"
                  className="inline-flex items-center gap-1 sm:gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#D8E0F0] hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Drehen
                </button>
                <button
                  type="button"
                  onClick={() => setBoardThemeMenuOpen((o) => !o)}
                  aria-expanded={boardThemeMenuOpen}
                  aria-label="Brett-Design"
                  title="Brett-Design wählen"
                  className={`inline-flex items-center gap-1 sm:gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg border text-xs font-medium transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    boardThemeMenuOpen
                      ? 'border-indigo-400/60 bg-indigo-500/20 text-white'
                      : 'border-white/10 bg-white/[0.04] text-[#D8E0F0] hover:bg-white/[0.08]'
                  }`}
                >
                  <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                  Design
                </button>
              </div>

              {boardThemeMenuOpen && (
                <div className="studio-panel w-full mt-2 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#D8E0F0]">
                    <span>Brett-Design wählen</span>
                    <button
                      type="button"
                      onClick={() => setBoardThemeMenuOpen(false)}
                      className="text-[#8F99B0] hover:text-white"
                    >
                      Fertig
                    </button>
                  </div>
                  <BoardThemePicker
                    compact
                    onSelect={() => setBoardThemeMenuOpen(false)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right column: Review Filter + Move Detail + Eval curve + Move list */}
          <aside className="studio-panel flex flex-col rounded-2xl h-[640px] lg:h-[740px] overflow-hidden">
            {/* Compact Own-Side & Filter Segmented Strip */}
            <div className="px-4 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-black/20">
              <div className="flex items-center gap-1 rounded-lg bg-black/35 p-0.5 border border-white/[0.06]">
                {(
                  [
                    { id: 'w', label: 'Weiß' },
                    { id: 'b', label: 'Schwarz' },
                    { id: 'all', label: 'Beide' },
                  ] as const
                ).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={colorFilter === c.id}
                    onClick={() => {
                      clearFastForward();
                      clearSubMode();
                      setColorFilter(c.id);
                    }}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      colorFilter === c.id
                        ? 'bg-indigo-500/30 text-white'
                        : 'text-[#8F99B0] hover:text-white'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-black/35 p-0.5 border border-white/[0.06]">
                {(
                  [
                    {
                      id: 'filtered',
                      label: 'Gefiltert',
                      title: 'Top-Züge (Brillant, Großartig, Exzellent), Fehler & Verpasstes',
                    },
                    {
                      id: 'all',
                      label: 'Alle Züge',
                      title: 'Alle Züge der gewählten Seite anzeigen',
                    },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    title={m.title}
                    aria-pressed={focusMode === m.id}
                    onClick={() => {
                      clearFastForward();
                      clearSubMode();
                      setFocusMode(m.id);
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      focusMode === m.id
                        ? 'bg-cyan-500/25 text-cyan-100'
                        : 'text-[#8F99B0] hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <MoveDetailPanel
              move={currentMove}
              analyzed={currentAnalyzed}
              standaloneDeepCheck={standaloneDeep}
              isDeepChecking={
                deepCheckingPly !== null && deepCheckingPly === currentPly
              }
              deepCheckError={deepCheckError}
              onDeepCheck={handleDeepCheck}
              retryState={retryPanelState}
              showLineState={showLinePanelState}
              onStartRetry={handleStartRetry}
              onResetRetry={handleResetRetry}
              onHintRetry={handleHintRetry}
              onStartShowLine={handleStartShowLine}
              onToggleShowLinePlay={handleToggleShowLinePlay}
              onStepShowLine={handleStepShowLine}
              onExitSubMode={clearSubMode}
            />

            <div className="px-4 py-2.5 border-b border-white/[0.08]">
              <EvaluationChart
                moves={analyzedMoves}
                currentPly={currentPly}
                onSelectPly={goToPly}
              />
            </div>

            <MoveList
              moves={game?.moves ?? []}
              analyzedMoves={analyzedMoves}
              currentPly={currentPly}
              colorFilter={colorFilter}
              onSelectPly={goToPly}
            />
          </aside>
        </section>

        {/* PGN Import & 4 Analysis Profiles + Live Progress */}
        <PgnImportPanel
          pgnText={pgnText}
          onPgnChange={setPgnText}
          profileId={profileId}
          onProfileChange={setProfileId}
          colorFilter={colorFilter}
          onColorFilterChange={setColorFilter}
          onAnalyze={() => void loadAndAnalyzePGN(pgnText, profileId, colorFilter)}
          onCancel={cancelAnalysis}
          onLoadSample={(samplePgn) => {
            loadPGN(samplePgn);
          }}
          isAnalyzing={isAnalyzing}
          progress={progress}
          error={error}
        />

        {/* Game Review Summary once analysis has started */}
        {summary && (
          <AnalysisSummary
            summary={summary}
            whiteName={game?.headers.White ?? 'Weiß'}
            blackName={game?.headers.Black ?? 'Schwarz'}
          />
        )}

        {/* Expected Points Threshold Reference */}
        <ScoringModelSection />
      </div>
    );
  }
);

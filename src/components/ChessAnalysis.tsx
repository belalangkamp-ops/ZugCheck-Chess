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
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowRight,
  RotateCw,
} from 'lucide-react';
import {
  ANALYSIS_PROFILES,
  DEEP_CHECK_CONFIG,
  type AnalysisProfileId,
  type AnalyzedMove,
  type ChessAnalysisHandle,
  type ParsedGame,
  type PositionEvaluation,
} from '../types/chess';
import { StockfishEngine } from '../engine/stockfishWorker';
import { parsePgnGame, singleUciToSan } from '../analysis/pgnParser';
import { classifyMove } from '../analysis/classifyMove';
import { buildGameSummary } from '../analysis/summary';
import { SAMPLE_GAMES } from '../analysis/sampleGames';
import { ChessBoard } from './ChessBoard';
import { EvaluationBar } from './EvaluationBar';
import { EvaluationChart } from './EvaluationChart';
import { MoveList } from './MoveList';
import { MoveDetailPanel } from './MoveDetailPanel';
import { AnalysisSummary } from './AnalysisSummary';
import { PgnImportPanel } from './PgnImportPanel';
import { ScoringModelSection } from './ScoringModelSection';

interface ChessAnalysisProps {
  initialPgn?: string;
  initialProfileId?: AnalysisProfileId;
}

const DEFAULT_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Main reusable Chess Analysis component.
 * Exposes `loadAndAnalyzePGN(pgnString, profileId?)` via `ref` so Part 2
 * (live play mode) can seamlessly hand off any PGN string.
 */
export const ChessAnalysis = forwardRef<ChessAnalysisHandle, ChessAnalysisProps>(
  function ChessAnalysis(
    { initialPgn = SAMPLE_GAMES[0].pgn, initialProfileId = 'light' },
    ref
  ) {
    const engineRef = useRef<StockfishEngine | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);

    const [pgnText, setPgnText] = useState(initialPgn);
    const [profileId, setProfileId] = useState<AnalysisProfileId>(initialProfileId);
    const [game, setGame] = useState<ParsedGame | null>(() => {
      try {
        return parsePgnGame(initialPgn);
      } catch {
        return null;
      }
    });
    const [analyzedMoves, setAnalyzedMoves] = useState<AnalyzedMove[]>([]);
    const [currentPly, setCurrentPly] = useState<number>(-1);
    const [flipped, setFlipped] = useState(false);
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

    // Lazily obtain persistent Stockfish Worker instance
    const getEngine = useCallback(() => {
      if (!engineRef.current) {
        engineRef.current = new StockfishEngine();
      }
      return engineRef.current;
    }, []);

    // Clean up worker on unmount
    useEffect(() => {
      return () => {
        abortControllerRef.current?.abort();
        engineRef.current?.terminate();
        engineRef.current = null;
      };
    }, []);

    const cancelAnalysis = useCallback(() => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      engineRef.current?.stop();
      setIsAnalyzing(false);
    }, []);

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
      async (parsed: ParsedGame, targetProfileId: AnalysisProfileId) => {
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

          // Jump to move 1 if user hasn't moved off start
          setCurrentPly((prev) => (prev === -1 && results.length > 0 ? 0 : prev));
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
      async (pgnString: string, overrideProfileId?: AnalysisProfileId) => {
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
        await runAnalysisForGame(parsed, targetProfile);
      },
      [profileId, runAnalysisForGame]
    );

    // Trigger deep check (depth 20+, MultiPV 3) on a single move's position BEFORE the move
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

    const goToPly = useCallback(
      (ply: number) => {
        if (!game) {
          setCurrentPly(-1);
          return;
        }
        setCurrentPly(Math.max(-1, Math.min(game.moves.length - 1, ply)));
      },
      [game]
    );

    const flipBoard = useCallback(() => {
      setFlipped((f) => !f);
    }, []);

    // Expose clean imperative interface for Part 2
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

    // Keyboard shortcuts (ArrowLeft, ArrowRight, Home, End, F to flip)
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
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setCurrentPly((p) => Math.max(-1, p - 1));
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setCurrentPly((p) =>
            game ? Math.min(game.moves.length - 1, p + 1) : -1
          );
        } else if (e.key === 'Home') {
          e.preventDefault();
          setCurrentPly(-1);
        } else if (e.key === 'End') {
          e.preventDefault();
          if (game) setCurrentPly(game.moves.length - 1);
        } else if (e.key === 'f' || e.key === 'F') {
          setFlipped((f) => !f);
        }
      };
      window.addEventListener('keydown', onKeyDown);
      return () => window.removeEventListener('keydown', onKeyDown);
    }, [game]);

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

    // Show best move arrow on the board pointing to the engine's preferred alternative
    const standaloneDeep = currentPly >= 0 ? standaloneDeepChecks[currentPly] ?? null : null;
    const bestMoveArrowUci =
      currentAnalyzed?.deepCheck?.bestMoveUci ??
      standaloneDeep?.bestMoveUci ??
      currentAnalyzed?.bestMoveUci ??
      null;

    const summary = useMemo(() => {
      if (analyzedMoves.length === 0) return null;
      return buildGameSummary(analyzedMoves);
    }, [analyzedMoves]);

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

    return (
      <div className="space-y-8">
        {/* Main Analysis Workspace */}
        <section
          id="analyse"
          aria-label="Schachbrett und Analyse-Werkzeug"
          className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_420px] gap-6 items-start"
        >
          {/* Left column: Players + Eval Bar + Chessboard + Navigation Controls */}
          <div className="w-full max-w-[640px] mx-auto lg:mx-0 space-y-2.5">
            {/* Top player bar */}
            <div className="flex items-center justify-between gap-3 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-block w-3 h-3 rounded-[2px] border border-[#3B424D] shrink-0 ${
                    flipped ? 'bg-[#EAE7DF]' : 'bg-[#1E2228]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#E8ECF1] truncate">
                  {topPlayerName}
                </span>
                {topPlayerElo && (
                  <span className="font-mono text-xs text-[#7E8794]">
                    {topPlayerElo}
                  </span>
                )}
              </div>
              {game?.openingName && (
                <span className="text-xs text-[#8B94A3] truncate max-w-[240px]">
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
                <ChessBoard
                  fen={currentFen}
                  flipped={flipped}
                  lastMove={
                    currentMove
                      ? { from: currentMove.from, to: currentMove.to }
                      : null
                  }
                  bestMoveUci={bestMoveArrowUci}
                  showBestMoveArrow={showBestMoveArrow}
                  moveCategory={currentAnalyzed?.category ?? null}
                  moveBadgeSquare={currentAnalyzed?.to ?? null}
                />
              </div>
            </div>

            {/* Bottom player bar + compact controls */}
            <div className="flex items-center justify-between gap-3 px-1 pt-0.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`inline-block w-3 h-3 rounded-[2px] border border-[#3B424D] shrink-0 ${
                    flipped ? 'bg-[#1E2228]' : 'bg-[#EAE7DF]'
                  }`}
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[#E8ECF1] truncate">
                  {bottomPlayerName}
                </span>
                {bottomPlayerElo && (
                  <span className="font-mono text-xs text-[#7E8794]">
                    {bottomPlayerElo}
                  </span>
                )}
              </div>
              {game?.headers.Result && (
                <span className="font-mono text-xs text-[#8B94A3]">
                  Ergebnis {game.headers.Result}
                </span>
              )}
            </div>

            {/* Move navigation toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => goToPly(-1)}
                  disabled={currentPly <= -1}
                  aria-label="Anfang der Partie"
                  title="Anfang (Pos1)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-[4px] border border-[#262B33] bg-[#181B20] text-[#D6DCE5] hover:bg-[#22272F] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                >
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => goToPly(currentPly - 1)}
                  disabled={currentPly <= -1}
                  aria-label="Zurück"
                  title="Zurück (←)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-[4px] border border-[#262B33] bg-[#181B20] text-[#D6DCE5] hover:bg-[#22272F] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => goToPly(currentPly + 1)}
                  disabled={currentPly >= maxPly}
                  aria-label="Vorwärts"
                  title="Vorwärts (→)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-[4px] border border-[#262B33] bg-[#181B20] text-[#D6DCE5] hover:bg-[#22272F] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => goToPly(maxPly)}
                  disabled={currentPly >= maxPly}
                  aria-label="Ende der Partie"
                  title="Ende (Ende)"
                  className="inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-[4px] border border-[#262B33] bg-[#181B20] text-[#D6DCE5] hover:bg-[#22272F] disabled:opacity-35 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                >
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowBestMoveArrow((v) => !v)}
                  aria-pressed={showBestMoveArrow}
                  className={`inline-flex items-center gap-1 sm:gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-[4px] border text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650] ${
                    showBestMoveArrow
                      ? 'border-[#354032] bg-[#20271E] text-[#D7E6D1]'
                      : 'border-[#262B33] bg-[#181B20] text-[#9AA4B2] hover:text-[#E8ECF1]'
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
                  className="inline-flex items-center gap-1 sm:gap-1.5 h-9 sm:h-10 px-2.5 sm:px-3 rounded-[4px] border border-[#262B33] bg-[#181B20] text-xs font-medium text-[#D6DCE5] hover:bg-[#22272F] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7FA650]"
                >
                  <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Drehen
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Move detail + Eval curve + Move list */}
          <aside className="flex flex-col rounded-[4px] border border-[#262B33] bg-[#181B20] h-[540px] lg:h-[640px] overflow-hidden">
            <MoveDetailPanel
              move={currentMove}
              analyzed={currentAnalyzed}
              standaloneDeepCheck={standaloneDeep}
              isDeepChecking={
                deepCheckingPly !== null && deepCheckingPly === currentPly
              }
              deepCheckError={deepCheckError}
              onDeepCheck={handleDeepCheck}
            />

            <div className="px-4 py-2.5 border-b border-[#262B33]">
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
          onAnalyze={() => void loadAndAnalyzePGN(pgnText, profileId)}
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

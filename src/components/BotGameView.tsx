import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol } from 'chess.js';
import { Flag, Handshake, Palette, Play, RotateCw } from 'lucide-react';
import { StockfishEngine } from '../engine/stockfishWorker';
import { calculateEpLoss } from '../analysis/expectedPoints';
import {
  calculateAdaptiveBotThinkMs,
  classifyPlayerMoveQualityFromEpLoss,
  getBotStrengthConfig,
  MAX_BOT_ELO,
  MIN_BOT_ELO,
  parseBotElo,
  sanitizeIntegerEloInput,
  type PlayerMoveQuality,
} from '../engine/botConfig';
import {
  detectGameOutcome,
  exportGamePgn,
  formatClockMs,
  getTimeControl,
  TIME_CONTROLS,
  type GameOutcome,
} from '../game/chessRules';
import type { ProfileRow, TimeControlId } from '../lib/supabase';
import { updateOwnProfileRating } from '../services/onlineService';
import { computeNextProfileStats, outcomeToEloScore } from '../game/elo';
import { getChessMoveSoundType, playChessSound } from '../utils/sound';
import { PlayableBoard } from './PlayableBoard';
import { GameResultOverlay } from './GameResultOverlay';
import { BoardThemePicker } from './BoardThemePicker';

type ColorChoice = 'w' | 'b' | 'random';

export interface BotPracticeSetup {
  fen: string;
  playerColor: Color;
  label?: string;
}

interface BotGameViewProps {
  soundEnabled: boolean;
  defaultFlipped: boolean;
  profile?: ProfileRow | null;
  onProfileUpdated?: (profile: ProfileRow) => void;
  initialPractice?: BotPracticeSetup | null;
  onClearPractice?: () => void;
  onAnalyzePgn: (pgn: string, ownColor?: Color) => void;
  onBackHome: () => void;
}

const ELO_PRESETS = [400, 850, 1200, 1600, 2000, 2400];
const STANDARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function BotGameView({
  soundEnabled,
  defaultFlipped,
  profile = null,
  onProfileUpdated,
  initialPractice = null,
  onClearPractice,
  onAnalyzePgn,
  onBackHome,
}: BotGameViewProps) {
  const [phase, setPhase] = useState<'setup' | 'playing'>('setup');
  const [eloInput, setEloInput] = useState('1200');
  const [eloError, setEloError] = useState<string | null>(null);
  const [colorChoice, setColorChoice] = useState<ColorChoice>('w');
  const [timeControlId, setTimeControlId] = useState<TimeControlId>('10+0');

  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [botElo, setBotElo] = useState(1200);
  const [flipped, setFlipped] = useState(defaultFlipped);
  const [fen, setFen] = useState(() => new Chess().fen());
  const [movesSan, setMovesSan] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [botThinking, setBotThinking] = useState(false);
  const [drawMessage, setDrawMessage] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<GameOutcome | null>(null);
  const [designMenuOpen, setDesignMenuOpen] = useState(false);

  const [whiteTimeMs, setWhiteTimeMs] = useState<number | null>(600_000);
  const [blackTimeMs, setBlackTimeMs] = useState<number | null>(600_000);

  const chessRef = useRef<Chess>(new Chess());
  const engineRef = useRef<StockfishEngine | null>(null);
  const botAbortRef = useRef<AbortController | null>(null);
  const botDelayTimerRef = useRef<number | null>(null);
  const clocksRef = useRef<{ w: number | null; b: number | null }>({
    w: 600_000,
    b: 600_000,
  });
  clocksRef.current = { w: whiteTimeMs, b: blackTimeMs };
  const moveClocksRef = useRef<Array<number | null>>([]);
  const ratingRecordedRef = useRef(false);
  const lastPlayerMoveRef = useRef<{
    fenBefore: string;
    fenAfter: string;
    uci: string;
    wasCapture: boolean;
    wasCheck: boolean;
  } | null>(null);

  const preset = useMemo(() => getTimeControl(timeControlId), [timeControlId]);
  const botConfig = useMemo(() => getBotStrengthConfig(botElo), [botElo]);
  const botColor: Color = playerColor === 'w' ? 'b' : 'w';

  const whiteName = playerColor === 'w' ? 'Du' : `Stockfish (${botElo})`;
  const blackName = playerColor === 'b' ? 'Du' : `Stockfish (${botElo})`;

  const cleanupBot = useCallback(() => {
    botAbortRef.current?.abort();
    botAbortRef.current = null;
    if (botDelayTimerRef.current !== null) {
      window.clearTimeout(botDelayTimerRef.current);
      botDelayTimerRef.current = null;
    }
    engineRef.current?.stop();
    setBotThinking(false);
  }, []);

  useEffect(() => {
    return () => {
      cleanupBot();
      engineRef.current?.terminate();
      engineRef.current = null;
    };
  }, [cleanupBot]);

  const startFromCustomPractice = useCallback(
    (practice: BotPracticeSetup) => {
      cleanupBot();
      let instance: Chess;
      try {
        instance = new Chess(practice.fen);
      } catch {
        instance = new Chess();
      }
      if (practice.fen.trim() !== STANDARD_FEN) {
        instance.header('SetUp', '1');
        instance.header('FEN', instance.fen());
      }
      chessRef.current = instance;
      lastPlayerMoveRef.current = null;
      moveClocksRef.current = [];

      const tc = getTimeControl('none');
      setTimeControlId('none');
      setPlayerColor(practice.playerColor);
      setFlipped(practice.playerColor === 'b');
      setFen(instance.fen());
      setMovesSan([]);
      setLastMove(null);
      setOutcome(null);
      setDrawMessage(null);
      setWhiteTimeMs(tc.initialMs);
      setBlackTimeMs(tc.initialMs);
      setPhase('playing');
    },
    [cleanupBot]
  );

  useEffect(() => {
    if (initialPractice) {
      startFromCustomPractice(initialPractice);
    }
  }, [initialPractice, startFromCustomPractice]);

  const finishGame = useCallback(
    (finalOutcome: GameOutcome) => {
      cleanupBot();
      setOutcome(finalOutcome);
      playChessSound('gameover', soundEnabled);

      if (
        !ratingRecordedRef.current &&
        profile &&
        !initialPractice &&
        chessRef.current.history().length >= 2
      ) {
        ratingRecordedRef.current = true;
        const score = outcomeToEloScore(finalOutcome.winner, playerColor);
        const { patch } = computeNextProfileStats(profile, botElo, score);
        void updateOwnProfileRating(profile.user_id, patch)
          .then((updated) => onProfileUpdated?.(updated))
          .catch(() => {
            // Keep UI quiet on offline/storage failures
          });
      }
    },
    [botElo, cleanupBot, initialPractice, onProfileUpdated, playerColor, profile, soundEnabled]
  );

  // Run chess clock tick during active play
  useEffect(() => {
    if (phase !== 'playing' || outcome || preset.initialMs === null) return;
    if (movesSan.length === 0) return;

    let lastTick = performance.now();
    const interval = window.setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;

      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setWhiteTimeMs((prev) => {
          if (prev === null) return null;
          const next = Math.max(0, prev - dt);
          if (next === 0) {
            finishGame({ result: '0-1', winner: 'b', reason: 'Zeitablauf' });
          }
          return next;
        });
      } else {
        setBlackTimeMs((prev) => {
          if (prev === null) return null;
          const next = Math.max(0, prev - dt);
          if (next === 0) {
            finishGame({ result: '1-0', winner: 'w', reason: 'Zeitablauf' });
          }
          return next;
        });
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [phase, outcome, preset.initialMs, movesSan.length, finishGame]);

  const applyMoveInternal = useCallback(
    (from: string, to: string, promotion?: PieceSymbol): boolean => {
      const chess = chessRef.current;
      const mover = chess.turn();
      const fenBefore = chess.fen();
      let executed;
      try {
        executed = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!executed) return false;

      if (mover === playerColor) {
        lastPlayerMoveRef.current = {
          fenBefore,
          fenAfter: chess.fen(),
          uci: `${executed.from}${executed.to}${executed.promotion ?? ''}`,
          wasCapture: Boolean(executed.captured),
          wasCheck: chess.inCheck(),
        };
      }

      // Apply increment & snapshot clock for PGN {[%clk ...]} export
      const rawClockBeforeInc = mover === 'w' ? clocksRef.current.w : clocksRef.current.b;
      const clockAfterMoveMs =
        rawClockBeforeInc === null ? null : rawClockBeforeInc + preset.incrementMs;
      if (preset.incrementMs > 0) {
        if (mover === 'w') {
          setWhiteTimeMs((p) => (p === null ? null : p + preset.incrementMs));
        } else {
          setBlackTimeMs((p) => (p === null ? null : p + preset.incrementMs));
        }
      }
      moveClocksRef.current.push(
        clockAfterMoveMs !== null ? Math.round((clockAfterMoveMs / 1000) * 10) / 10 : null
      );

      setFen(chess.fen());
      setMovesSan(chess.history());
      setLastMove({ from: executed.from, to: executed.to });
      setDrawMessage(null);

      playChessSound(getChessMoveSoundType(executed), soundEnabled);

      const gameOutcome = detectGameOutcome(chess);
      if (gameOutcome) {
        finishGame(gameOutcome);
      }

      return true;
    },
    [finishGame, playerColor, preset.incrementMs, soundEnabled]
  );

  // Trigger Stockfish bot move whenever it is the bot's turn
  useEffect(() => {
    if (phase !== 'playing' || outcome) return;
    if (chessRef.current.turn() !== botColor) return;

    const controller = new AbortController();
    botAbortRef.current = controller;
    setBotThinking(true);

    const thinkStarted = performance.now();
    const chessSnapshot = chessRef.current;
    const plyCount = chessSnapshot.history().length;
    const legalMovesCount = chessSnapshot.moves().length;
    const inCheckNow = chessSnapshot.inCheck();
    const hasQueens = chessSnapshot
      .board()
      .some((row) => row.some((sq) => sq && sq.type === 'q'));
    const botClockNow = botColor === 'w' ? clocksRef.current.w : clocksRef.current.b;
    const playerMoveInfo = lastPlayerMoveRef.current;

    const runBot = async () => {
      try {
        if (!engineRef.current) {
          engineRef.current = new StockfishEngine();
        }

        // Assess how challenging the player's last move was (fast shallow check)
        let playerMoveQuality: PlayerMoveQuality = 'neutral';
        if (playerMoveInfo && (botClockNow === null || botClockNow > 7_000)) {
          try {
            const evalBefore = await engineRef.current.analyzePosition(
              playerMoveInfo.fenBefore,
              { depth: 7, movetimeMs: 110, multiPv: 1, signal: controller.signal }
            );
            if (controller.signal.aborted) return;

            const wasEngineBest = evalBefore.bestMoveUci === playerMoveInfo.uci;
            if (wasEngineBest) {
              playerMoveQuality = 'strong';
            } else {
              const evalAfter = await engineRef.current.analyzePosition(
                playerMoveInfo.fenAfter,
                { depth: 7, movetimeMs: 110, multiPv: 1, signal: controller.signal }
              );
              if (controller.signal.aborted) return;
              const epLoss = calculateEpLoss(
                evalBefore.whiteEp,
                evalAfter.whiteEp,
                playerColor
              );
              playerMoveQuality = classifyPlayerMoveQualityFromEpLoss(epLoss, false);
            }
          } catch (evalErr) {
            if (evalErr instanceof DOMException && evalErr.name === 'AbortError') {
              return;
            }
            playerMoveQuality = 'neutral';
          }
        }

        const targetDelayMs = calculateAdaptiveBotThinkMs({
          ply: plyCount,
          timeControl: timeControlId,
          botClockMs: botClockNow,
          legalMovesCount,
          inCheck: inCheckNow,
          lastMoveWasCapture: playerMoveInfo?.wasCapture ?? false,
          lastMoveWasCheck: playerMoveInfo?.wasCheck ?? false,
          hasQueens,
          playerMoveQuality,
        });

        const chosenUci = await engineRef.current.chooseBotMove(
          chessRef.current.fen(),
          botConfig,
          controller.signal
        );
        if (controller.signal.aborted || !chosenUci) return;

        const elapsed = performance.now() - thinkStarted;
        const remainingWait = Math.max(0, targetDelayMs - elapsed);

        botDelayTimerRef.current = window.setTimeout(() => {
          if (controller.signal.aborted) return;
          const from = chosenUci.slice(0, 2);
          const to = chosenUci.slice(2, 4);
          const promo =
            chosenUci.length >= 5
              ? (chosenUci[4] as PieceSymbol)
              : undefined;
          applyMoveInternal(from, to, promo);
          setBotThinking(false);
        }, remainingWait);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setBotThinking(false);
      }
    };

    void runBot();

    return () => {
      controller.abort();
      if (botDelayTimerRef.current !== null) {
        window.clearTimeout(botDelayTimerRef.current);
        botDelayTimerRef.current = null;
      }
    };
  }, [phase, outcome, fen, botColor, botConfig, playerColor, timeControlId, applyMoveInternal]);

  const startGame = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsed = parseBotElo(eloInput);
    if (parsed.value === null) {
      setEloError(parsed.error);
      return;
    }
    setEloError(null);
    cleanupBot();
    onClearPractice?.();

    const chosenColor: Color =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const tc = getTimeControl(timeControlId);

    chessRef.current = new Chess();
    lastPlayerMoveRef.current = null;
    moveClocksRef.current = [];
    ratingRecordedRef.current = false;
    setBotElo(parsed.value);
    setPlayerColor(chosenColor);
    setFlipped(chosenColor === 'b');
    setFen(chessRef.current.fen());
    setMovesSan([]);
    setLastMove(null);
    setOutcome(null);
    setDrawMessage(null);
    setWhiteTimeMs(tc.initialMs);
    setBlackTimeMs(tc.initialMs);
    setPhase('playing');
  };

  const handlePlayerMove = (from: string, to: string, promotion?: PieceSymbol) => {
    if (outcome || botThinking) return;
    if (chessRef.current.turn() !== playerColor) return;
    applyMoveInternal(from, to, promotion);
  };

  const handleResign = () => {
    if (outcome) return;
    const winner: Color = playerColor === 'w' ? 'b' : 'w';
    finishGame({
      result: winner === 'w' ? '1-0' : '0-1',
      winner,
      reason: 'Aufgabe',
    });
  };

  const handleDrawOffer = () => {
    if (outcome) return;
    // Simple realistic bot rule: accepts draw if game is long and quiet (halfmove clock >= 20)
    const halfMoveClock = Number.parseInt(chessRef.current.fen().split(' ')[4] ?? '0', 10);
    if (movesSan.length >= 40 && halfMoveClock >= 20) {
      finishGame({ result: '1/2-1/2', winner: 'draw', reason: 'Remis vereinbart' });
    } else {
      setDrawMessage('Bot lehnt das Remis-Angebot ab.');
    }
  };

  const handleAnalyze = () => {
    const tcHeader =
      preset.initialMs !== null
        ? `${Math.round(preset.initialMs / 1000)}+${Math.round(preset.incrementMs / 1000)}`
        : undefined;
    const pgn = exportGamePgn(
      chessRef.current,
      whiteName,
      blackName,
      outcome,
      `Bot-Partie (Elo ${botElo})`,
      {
        moveClockSeconds: moveClocksRef.current,
        timeControlHeader: tcHeader,
      }
    );
    onAnalyzePgn(pgn, playerColor);
  };

  if (phase === 'setup') {
    const liveParsed = parseBotElo(eloInput);
    const previewCfg =
      liveParsed.value !== null ? getBotStrengthConfig(liveParsed.value) : null;

    return (
      <section
        aria-labelledby="bot-setup-heading"
        className="max-w-xl mx-auto studio-panel rounded-2xl p-6 sm:p-7 space-y-6"
      >
        <div>
          <h1
            id="bot-setup-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#F5F7FF]"
          >
            Gegen Stockfish-Bot spielen
          </h1>
          <p className="text-sm text-[#8F99B0] mt-1">
            Gib eine beliebige Ganzzahl-Elo zwischen {MIN_BOT_ELO} und {MAX_BOT_ELO} ein.
          </p>
        </div>

        <form onSubmit={startGame} className="space-y-5">
          {/* Custom integer-only Elo input */}
          <div className="space-y-2">
            <label
              htmlFor="bot-elo-input"
              className="block text-xs font-medium text-[#9DA7BE]"
            >
              Bot-Elo (nur ganze Zahlen)
            </label>
            <input
              id="bot-elo-input"
              type="number"
              inputMode="numeric"
              step="1"
              min={MIN_BOT_ELO}
              max={MAX_BOT_ELO}
              value={eloInput}
              onKeyDown={(e) => {
                if (['.', ',', 'e', 'E', '+', '-'].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={(e) => {
                const digitsOnly = sanitizeIntegerEloInput(e.target.value);
                setEloInput(digitsOnly);
                setEloError(null);
              }}
              placeholder="z. B. 850"
              className="w-full studio-well rounded-xl px-3.5 py-2.5 font-mono text-lg font-semibold text-[#F5F7FF] focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-400/35"
            />
            {eloError && (
              <div role="alert" className="text-xs text-rose-300">
                {eloError}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {ELO_PRESETS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => {
                    setEloInput(String(val));
                    setEloError(null);
                  }}
                  className={`px-2.5 py-1 rounded-lg border font-mono text-xs transition-all ${
                    eloInput === String(val)
                      ? 'border-indigo-400/60 bg-indigo-500/20 text-white shadow-[0_0_16px_rgba(99,102,241,0.2)]'
                      : 'border-white/10 bg-white/[0.03] text-[#98A2B8] hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
            {previewCfg && (
              <div className="text-xs text-[#808BA4] font-mono pt-1">
                {previewCfg.mode === 'uci_elo'
                  ? `UCI_LimitStrength · UCI_Elo ${previewCfg.uciElo}`
                  : `Skill Level ${previewCfg.skillLevel} · Tiefe ${previewCfg.depth} · MultiPV ${previewCfg.multiPv}`}
              </div>
            )}
          </div>

          {/* Color selection */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[#9DA7BE]">
              Eigene Farbe
            </legend>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'w', label: 'Weiß' },
                  { id: 'b', label: 'Schwarz' },
                  { id: 'random', label: 'Zufall' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={colorChoice === c.id}
                  onClick={() => setColorChoice(c.id)}
                  className={`py-2 rounded-xl border text-sm font-medium transition-all ${
                    colorChoice === c.id
                      ? 'border-indigo-400/60 bg-indigo-500/20 text-white shadow-[0_0_16px_rgba(99,102,241,0.18)]'
                      : 'border-white/10 bg-white/[0.03] text-[#C6D0E3] hover:border-white/20 hover:bg-white/[0.06]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Clock selection */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[#9DA7BE]">
              Schachuhr
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  aria-pressed={timeControlId === tc.id}
                  onClick={() => setTimeControlId(tc.id)}
                  className={`py-2 rounded-xl border font-mono text-xs font-semibold transition-all ${
                    timeControlId === tc.id
                      ? 'border-cyan-400/55 bg-cyan-500/15 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.16)]'
                      : 'border-white/10 bg-white/[0.03] text-[#C6D0E3] hover:border-white/20 hover:bg-white/[0.06]'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            className="rgb-btn-primary w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Partie starten
          </button>
        </form>
      </section>
    );
  }

  // Group SAN moves into rows
  const moveRows: Array<{ num: number; w: string; b?: string }> = [];
  for (let i = 0; i < movesSan.length; i += 2) {
    moveRows.push({
      num: i / 2 + 1,
      w: movesSan[i],
      b: movesSan[i + 1],
    });
  }

  const topIsWhite = flipped;
  const topName = topIsWhite ? whiteName : blackName;
  const bottomName = topIsWhite ? blackName : whiteName;
  const topClock = topIsWhite ? whiteTimeMs : blackTimeMs;
  const bottomClock = topIsWhite ? blackTimeMs : whiteTimeMs;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
      {/* Board Column */}
      <div className="w-full max-w-[600px] mx-auto lg:mx-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#EDF0F7] truncate">
            {topName}
            {botThinking && ((topIsWhite && botColor === 'w') || (!topIsWhite && botColor === 'b')) && (
              <span className="text-xs font-normal text-cyan-300/85 ml-2">denkt nach…</span>
            )}
          </span>
          <span className="studio-well font-mono text-sm font-semibold px-3 py-1 rounded-lg text-[#EDF0F7]">
            {formatClockMs(topClock)}
          </span>
        </div>

        <PlayableBoard
          fen={fen}
          flipped={flipped}
          movableColor={outcome ? null : playerColor}
          lastMove={lastMove}
          disabled={botThinking || Boolean(outcome)}
          onMove={handlePlayerMove}
        />

        <div className="flex items-center justify-between gap-3 px-1">
          <span className="text-sm font-semibold text-[#EDF0F7] truncate">
            {bottomName}
            {botThinking && ((topIsWhite && botColor === 'b') || (!topIsWhite && botColor === 'w')) && (
              <span className="text-xs font-normal text-cyan-300/85 ml-2">denkt nach…</span>
            )}
          </span>
          <span className="studio-well font-mono text-sm font-semibold px-3 py-1 rounded-lg text-[#EDF0F7]">
            {formatClockMs(bottomClock)}
          </span>
        </div>
      </div>

      {/* Controls & Moves Column */}
      <aside className="studio-panel flex flex-col rounded-2xl h-[440px] lg:h-[600px] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F4F6FC] truncate">
              Bot · Elo {botElo}
            </div>
            {initialPractice && (
              <div
                className="text-[11px] text-cyan-300 truncate"
                data-testid="bot-practice-badge"
              >
                Übungsstellung{initialPractice.label ? ` · ${initialPractice.label}` : ''}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {initialPractice && (
              <button
                type="button"
                onClick={() => startFromCustomPractice(initialPractice)}
                className="px-2 py-1 rounded-lg border border-cyan-400/35 bg-cyan-500/12 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/20 transition-colors"
                title="Übungsstellung zurücksetzen"
              >
                Neu ab Stellung
              </button>
            )}
            <button
              type="button"
              onClick={() => setDesignMenuOpen((o) => !o)}
              aria-expanded={designMenuOpen}
              aria-label="Brett-Design"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
                designMenuOpen
                  ? 'border-cyan-400/55 bg-cyan-500/20 text-cyan-100'
                  : 'border-white/10 bg-white/[0.04] text-[#D8E0F0] hover:bg-white/[0.08]'
              }`}
            >
              <Palette className="w-3.5 h-3.5" aria-hidden="true" />
              Design
            </button>
            <button
              type="button"
              onClick={() => setFlipped((f) => !f)}
              aria-label="Brett drehen"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.04] text-xs text-[#D8E0F0] hover:bg-white/[0.08] transition-colors"
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              Drehen
            </button>
          </div>
        </div>

        {designMenuOpen && (
          <div className="px-3.5 py-3 border-b border-white/[0.08] bg-black/35 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[#D8E0F0]">
              <span>Brett- &amp; Figuren-Design (25)</span>
              <button
                type="button"
                onClick={() => setDesignMenuOpen(false)}
                className="text-[#8F99B0] hover:text-white"
              >
                Fertig
              </button>
            </div>
            <BoardThemePicker compact onSelect={() => setDesignMenuOpen(false)} />
          </div>
        )}

        {initialPractice && (
          <div className="px-4 py-2 border-b border-white/[0.07] bg-white/[0.02] flex items-center justify-between gap-2 text-xs">
            <span className="text-[#98A3BA]">Bot-Stärke anpassen:</span>
            <div className="flex items-center gap-1">
              {[800, 1200, 1600, 2000].map((elo) => (
                <button
                  key={elo}
                  type="button"
                  onClick={() => {
                    setBotElo(elo);
                    setEloInput(String(elo));
                  }}
                  className={`px-2 py-0.5 rounded font-mono text-[11px] transition-colors ${
                    botElo === elo
                      ? 'bg-indigo-500/30 border border-indigo-400/55 text-white font-semibold'
                      : 'bg-white/[0.04] border border-white/10 text-[#98A3BA] hover:text-white'
                  }`}
                >
                  {elo}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="dark-scroll flex-1 overflow-y-auto px-3 py-2">
          {moveRows.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#808BA4]">
              {playerColor === 'w'
                ? 'Du bist am Zug (Weiß).'
                : 'Stockfish beginnt als Weiß…'}
            </div>
          ) : (
            <div className="space-y-0.5 font-mono text-xs">
              {moveRows.map((r) => (
                <div
                  key={r.num}
                  className="grid grid-cols-[2.2rem_1fr_1fr] items-center py-1 px-1.5 rounded-md hover:bg-white/[0.05]"
                >
                  <span className="text-[#727D96] text-right pr-2">{r.num}.</span>
                  <span className="text-[#EDF0F7]">{r.w}</span>
                  <span className="text-[#B8C2D8]">{r.b ?? ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {drawMessage && (
          <div className="px-4 py-2 text-xs text-amber-300 border-t border-white/[0.07]">
            {drawMessage}
          </div>
        )}

        <div className="p-3 border-t border-white/[0.08] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDrawOffer}
            disabled={Boolean(outcome)}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-white/10 bg-white/[0.04] text-xs font-medium text-[#D8E0F0] hover:bg-white/[0.08] disabled:opacity-45 transition-colors"
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            Remis
          </button>
          <button
            type="button"
            onClick={handleResign}
            disabled={Boolean(outcome)}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-rose-500/35 bg-rose-500/10 text-xs font-medium text-rose-200 hover:bg-rose-500/15 disabled:opacity-45 transition-colors"
          >
            <Flag className="w-3.5 h-3.5" aria-hidden="true" />
            Aufgeben
          </button>
        </div>
      </aside>

      {outcome && (
        <GameResultOverlay
          outcome={outcome}
          whiteName={whiteName}
          blackName={blackName}
          onAnalyze={handleAnalyze}
          onPlayAgain={() => {
            if (initialPractice) {
              startFromCustomPractice(initialPractice);
            } else {
              setPhase('setup');
            }
          }}
          onBackHome={() => {
            onClearPractice?.();
            onBackHome();
          }}
        />
      )}
    </div>
  );
}

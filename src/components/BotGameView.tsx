import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol } from 'chess.js';
import { Flag, Handshake, Play, RotateCw } from 'lucide-react';
import { StockfishEngine } from '../engine/stockfishWorker';
import {
  getBotStrengthConfig,
  getNaturalThinkDelayMs,
  MAX_BOT_ELO,
  MIN_BOT_ELO,
  parseBotElo,
  sanitizeIntegerEloInput,
} from '../engine/botConfig';
import {
  detectGameOutcome,
  exportGamePgn,
  formatClockMs,
  getTimeControl,
  TIME_CONTROLS,
  type GameOutcome,
} from '../game/chessRules';
import type { TimeControlId } from '../lib/supabase';
import { playChessSound } from '../utils/sound';
import { PlayableBoard } from './PlayableBoard';
import { GameResultOverlay } from './GameResultOverlay';

type ColorChoice = 'w' | 'b' | 'random';

interface BotGameViewProps {
  soundEnabled: boolean;
  defaultFlipped: boolean;
  onAnalyzePgn: (pgn: string) => void;
  onBackHome: () => void;
}

const ELO_PRESETS = [400, 850, 1200, 1600, 2000, 2400];

export function BotGameView({
  soundEnabled,
  defaultFlipped,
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

  const [whiteTimeMs, setWhiteTimeMs] = useState<number | null>(600_000);
  const [blackTimeMs, setBlackTimeMs] = useState<number | null>(600_000);

  const chessRef = useRef<Chess>(new Chess());
  const engineRef = useRef<StockfishEngine | null>(null);
  const botAbortRef = useRef<AbortController | null>(null);
  const botDelayTimerRef = useRef<number | null>(null);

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

  const finishGame = useCallback(
    (finalOutcome: GameOutcome) => {
      cleanupBot();
      setOutcome(finalOutcome);
      playChessSound('gameover', soundEnabled);
    },
    [cleanupBot, soundEnabled]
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
      let executed;
      try {
        executed = chess.move({ from, to, promotion });
      } catch {
        return false;
      }
      if (!executed) return false;

      // Apply increment
      if (preset.incrementMs > 0) {
        if (mover === 'w') {
          setWhiteTimeMs((p) => (p === null ? null : p + preset.incrementMs));
        } else {
          setBlackTimeMs((p) => (p === null ? null : p + preset.incrementMs));
        }
      }

      setFen(chess.fen());
      setMovesSan(chess.history());
      setLastMove({ from: executed.from, to: executed.to });
      setDrawMessage(null);

      const gameOutcome = detectGameOutcome(chess);
      if (gameOutcome) {
        finishGame(gameOutcome);
      } else if (chess.inCheck()) {
        playChessSound('check', soundEnabled);
      } else if (executed.flags.includes('k') || executed.flags.includes('q')) {
        playChessSound('castle', soundEnabled);
      } else if (executed.captured) {
        playChessSound('capture', soundEnabled);
      } else {
        playChessSound('move', soundEnabled);
      }

      return true;
    },
    [finishGame, preset.incrementMs, soundEnabled]
  );

  // Trigger Stockfish bot move whenever it is the bot's turn
  useEffect(() => {
    if (phase !== 'playing' || outcome) return;
    if (chessRef.current.turn() !== botColor) return;

    const controller = new AbortController();
    botAbortRef.current = controller;
    setBotThinking(true);

    const thinkStarted = performance.now();
    const targetDelayMs = getNaturalThinkDelayMs(botConfig);

    const runBot = async () => {
      try {
        if (!engineRef.current) {
          engineRef.current = new StockfishEngine();
        }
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
  }, [phase, outcome, fen, botColor, botConfig, applyMoveInternal]);

  const startGame = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsed = parseBotElo(eloInput);
    if (parsed.value === null) {
      setEloError(parsed.error);
      return;
    }
    setEloError(null);
    cleanupBot();

    const chosenColor: Color =
      colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const tc = getTimeControl(timeControlId);

    chessRef.current = new Chess();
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
    const pgn = exportGamePgn(
      chessRef.current,
      whiteName,
      blackName,
      outcome,
      `Bot-Partie (Elo ${botElo})`
    );
    onAnalyzePgn(pgn);
  };

  if (phase === 'setup') {
    const liveParsed = parseBotElo(eloInput);
    const previewCfg =
      liveParsed.value !== null ? getBotStrengthConfig(liveParsed.value) : null;

    return (
      <section
        aria-labelledby="bot-setup-heading"
        className="max-w-xl mx-auto rounded-[4px] border border-[#262B33] bg-[#181B20] p-6 space-y-6"
      >
        <div>
          <h1
            id="bot-setup-heading"
            className="font-display text-2xl font-bold text-[#F2F5F0]"
          >
            Gegen Stockfish-Bot spielen
          </h1>
          <p className="text-sm text-[#8B94A3] mt-1">
            Gib eine beliebige Ganzzahl-Elo zwischen {MIN_BOT_ELO} und {MAX_BOT_ELO} ein.
          </p>
        </div>

        <form onSubmit={startGame} className="space-y-5">
          {/* Custom integer-only Elo input */}
          <div className="space-y-2">
            <label
              htmlFor="bot-elo-input"
              className="block text-xs font-medium text-[#9AA4B2]"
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
              className="w-full rounded-[4px] border border-[#2D333D] bg-[#121417] px-3.5 py-2.5 font-mono text-lg font-semibold text-[#F2F5F0] focus:border-[#7FA650] focus:outline-none focus:ring-1 focus:ring-[#7FA650]"
            />
            {eloError && (
              <div role="alert" className="text-xs text-[#F0A4A2]">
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
                  className={`px-2.5 py-1 rounded-[4px] border font-mono text-xs transition-colors ${
                    eloInput === String(val)
                      ? 'border-[#7FA650] bg-[#222B1F] text-[#F2F5F0]'
                      : 'border-[#2D333D] bg-[#14171C] text-[#9AA4B2] hover:text-[#E8ECF1]'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
            {previewCfg && (
              <div className="text-xs text-[#7E8794] font-mono pt-1">
                {previewCfg.mode === 'uci_elo'
                  ? `UCI_LimitStrength · UCI_Elo ${previewCfg.uciElo}`
                  : `Skill Level ${previewCfg.skillLevel} · Tiefe ${previewCfg.depth} · MultiPV ${previewCfg.multiPv}`}
              </div>
            )}
          </div>

          {/* Color selection */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[#9AA4B2]">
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
                  className={`py-2 rounded-[4px] border text-sm font-medium transition-colors ${
                    colorChoice === c.id
                      ? 'border-[#7FA650] bg-[#222B1F] text-[#F2F5F0]'
                      : 'border-[#2D333D] bg-[#14171C] text-[#C6CDD8] hover:border-[#414B59]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </fieldset>

          {/* Clock selection */}
          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-[#9AA4B2]">
              Schachuhr
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  aria-pressed={timeControlId === tc.id}
                  onClick={() => setTimeControlId(tc.id)}
                  className={`py-2 rounded-[4px] border font-mono text-xs font-semibold transition-colors ${
                    timeControlId === tc.id
                      ? 'border-[#7FA650] bg-[#222B1F] text-[#F2F5F0]'
                      : 'border-[#2D333D] bg-[#14171C] text-[#C6CDD8] hover:border-[#414B59]'
                  }`}
                >
                  {tc.label}
                </button>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-[4px] bg-[#7FA650] text-sm font-semibold text-[#111510] hover:bg-[#8FB85C] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3C972]"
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
          <span className="text-sm font-semibold text-[#E8ECF1] truncate">
            {topName}
            {botThinking && ((topIsWhite && botColor === 'w') || (!topIsWhite && botColor === 'b')) && (
              <span className="text-xs font-normal text-[#8B94A3] ml-2">denkt nach…</span>
            )}
          </span>
          <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-[#E8ECF1]">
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
          <span className="text-sm font-semibold text-[#E8ECF1] truncate">
            {bottomName}
            {botThinking && ((topIsWhite && botColor === 'b') || (!topIsWhite && botColor === 'w')) && (
              <span className="text-xs font-normal text-[#8B94A3] ml-2">denkt nach…</span>
            )}
          </span>
          <span className="font-mono text-sm font-semibold px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#181B20] text-[#E8ECF1]">
            {formatClockMs(bottomClock)}
          </span>
        </div>
      </div>

      {/* Controls & Moves Column */}
      <aside className="flex flex-col rounded-[4px] border border-[#262B33] bg-[#181B20] h-[440px] lg:h-[600px] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#262B33] flex items-center justify-between gap-2">
          <div className="text-sm font-semibold text-[#F0F3F7]">
            Bot · Elo {botElo}
          </div>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            aria-label="Brett drehen"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs text-[#D6DCE5] hover:bg-[#22272F]"
          >
            <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
            Drehen
          </button>
        </div>

        <div className="dark-scroll flex-1 overflow-y-auto px-3 py-2">
          {moveRows.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[#7E8794]">
              {playerColor === 'w'
                ? 'Du bist am Zug (Weiß).'
                : 'Stockfish beginnt als Weiß…'}
            </div>
          ) : (
            <div className="space-y-0.5 font-mono text-xs">
              {moveRows.map((r) => (
                <div
                  key={r.num}
                  className="grid grid-cols-[2.2rem_1fr_1fr] items-center py-1 px-1 rounded-[3px] hover:bg-[#1F242B]"
                >
                  <span className="text-[#6E7785] text-right pr-2">{r.num}.</span>
                  <span className="text-[#E8ECF1]">{r.w}</span>
                  <span className="text-[#C6CDD8]">{r.b ?? ''}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {drawMessage && (
          <div className="px-4 py-2 text-xs text-[#F0C15C] border-t border-[#22272F]">
            {drawMessage}
          </div>
        )}

        <div className="p-3 border-t border-[#262B33] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDrawOffer}
            disabled={Boolean(outcome)}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-[4px] border border-[#2D333D] bg-[#14171C] text-xs font-medium text-[#D6DCE5] hover:bg-[#22272F] disabled:opacity-45"
          >
            <Handshake className="w-3.5 h-3.5" aria-hidden="true" />
            Remis
          </button>
          <button
            type="button"
            onClick={handleResign}
            disabled={Boolean(outcome)}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-[4px] border border-[#5A2B2A] bg-[#241616] text-xs font-medium text-[#F0A4A2] hover:bg-[#2E1B1B] disabled:opacity-45"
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
          onPlayAgain={() => setPhase('setup')}
          onBackHome={onBackHome}
        />
      )}
    </div>
  );
}

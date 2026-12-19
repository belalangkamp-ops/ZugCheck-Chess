import { Chess } from 'chess.js';
import type { Color, PositionEvaluation, PvLine } from '../types/chess';
import { scoreToWhiteExpectedPoints } from '../analysis/expectedPoints';
import { uciMovesToSan } from '../analysis/pgnParser';
import { parseBestMoveLine, parseUciInfoLine, sortPvLines } from './uciParser';
import { pickSuboptimalMoveIndex, type BotStrengthConfig } from './botConfig';

export interface AnalyzeOptions {
  depth: number;
  movetimeMs: number;
  multiPv?: number;
  onUpdate?: (evalSnapshot: { depth: number; lines: PvLine[] }) => void;
  signal?: AbortSignal;
}

const WORKER_SCRIPT_URL = `${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`;

/**
 * Self-contained browser Web Worker wrapper for Stockfish WASM (single-threaded lite build).
 * Runs completely client-side with zero backend dependencies.
 */
export class StockfishEngine {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentMultiPv = 1;
  private activeAbort: (() => void) | null = null;
  private commandLock: Promise<void> = Promise.resolve();

  private runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.commandLock.then(task, task);
    this.commandLock = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private flushReady(worker: Worker): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const timer = window.setTimeout(() => {
        if (!done) {
          done = true;
          worker.removeEventListener('message', onReady);
          resolve();
        }
      }, 250);

      const onReady = (event: MessageEvent<string>) => {
        const text = String(event.data ?? '');
        if (text.includes('readyok')) {
          if (!done) {
            done = true;
            window.clearTimeout(timer);
            worker.removeEventListener('message', onReady);
            resolve();
          }
        }
      };

      worker.addEventListener('message', onReady);
      worker.postMessage('isready');
    });
  }

  public async init(): Promise<void> {
    if (this.readyPromise) {
      return this.readyPromise;
    }

    this.readyPromise = new Promise<void>((resolve, reject) => {
      try {
        const worker = new Worker(WORKER_SCRIPT_URL);
        this.worker = worker;

        let gotUciOk = false;
        const timeout = window.setTimeout(() => {
          if (!gotUciOk) {
            reject(new Error('Stockfish-Engine hat nicht rechtzeitig geantwortet.'));
          }
        }, 15000);

        const handleInitMessage = (event: MessageEvent<string>) => {
          const text = String(event.data ?? '');
          if (text.includes('uciok')) {
            gotUciOk = true;
            worker.postMessage('setoption name Hash value 32');
            worker.postMessage('setoption name MultiPV value 2');
            this.currentMultiPv = 2;
            worker.postMessage('isready');
          } else if (text.includes('readyok')) {
            window.clearTimeout(timeout);
            worker.removeEventListener('message', handleInitMessage);
            resolve();
          }
        };

        worker.addEventListener('message', handleInitMessage);
        worker.addEventListener('error', (err) => {
          window.clearTimeout(timeout);
          this.readyPromise = null;
          reject(
            new Error(
              err.message || 'Stockfish Web Worker konnte nicht geladen werden.'
            )
          );
        });

        worker.postMessage('uci');
      } catch (err) {
        this.readyPromise = null;
        reject(
          err instanceof Error
            ? err
            : new Error('Web Worker wird von diesem Browser nicht unterstützt.')
        );
      }
    });

    return this.readyPromise;
  }

  public stop(): void {
    if (this.activeAbort) {
      this.activeAbort();
      this.activeAbort = null;
    }
    this.worker?.postMessage('stop');
  }

  public terminate(): void {
    if (this.activeAbort) {
      this.activeAbort();
      this.activeAbort = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.readyPromise = null;
  }

  public async analyzePosition(
    fen: string,
    options: AnalyzeOptions
  ): Promise<PositionEvaluation> {
    const chess = new Chess(fen);
    const sideToMove: Color = chess.turn();

    // Terminal positions (checkmate / stalemate / insufficient material) need no engine search
    if (chess.isGameOver()) {
      if (chess.isCheckmate()) {
        const mateScore = { cp: null, mate: 0 };
        const whiteEp = sideToMove === 'w' ? 0 : 1;
        return {
          fen,
          depth: options.depth,
          sideToMove,
          lines: [],
          bestMoveUci: null,
          score: mateScore,
          whiteEp,
        };
      }
      return {
        fen,
        depth: options.depth,
        sideToMove,
        lines: [],
        bestMoveUci: null,
        score: { cp: 0, mate: null },
        whiteEp: 0.5,
      };
    }

    await this.init();
    if (!this.worker) {
      throw new Error('Stockfish-Engine ist nicht initialisiert.');
    }

    if (options.signal?.aborted) {
      throw new DOMException('Analyse abgebrochen', 'AbortError');
    }

    return this.runExclusive(async () => {
      if (options.signal?.aborted) {
        throw new DOMException('Analyse abgebrochen', 'AbortError');
      }

      const worker = this.worker;
      if (!worker) {
        throw new Error('Stockfish-Engine ist nicht initialisiert.');
      }

      const requestedMultiPv = Math.max(
        1,
        Math.min(options.multiPv ?? 2, chess.moves().length)
      );

      if (requestedMultiPv !== this.currentMultiPv) {
        worker.postMessage(`setoption name MultiPV value ${requestedMultiPv}`);
        this.currentMultiPv = requestedMultiPv;
      }

      // Ensure full analysis strength (in case a bot game changed these options)
      worker.postMessage('setoption name UCI_LimitStrength value false');
      worker.postMessage('setoption name Skill Level value 20');

    return new Promise<PositionEvaluation>((resolve, reject) => {
      const linesMap = new Map<number, PvLine>();
      let maxDepthSeen = 0;
      let settled = false;
      let safetyTimer: number | null = null;

      const cleanup = () => {
        if (safetyTimer !== null) {
          window.clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        worker.removeEventListener('message', onMessage);
        options.signal?.removeEventListener('abort', onAbort);
        if (this.activeAbort === onAbort) {
          this.activeAbort = null;
        }
      };

      const finish = (bestMoveFromEngine: string | null) => {
        if (settled) return;
        settled = true;
        cleanup();

        const sortedLines = sortPvLines(linesMap);
        const topLine = sortedLines[0];
        const fallbackScore = topLine ? topLine.score : { cp: 0, mate: null };
        const whiteEp = topLine
          ? topLine.whiteEp
          : scoreToWhiteExpectedPoints(fallbackScore, sideToMove);

        resolve({
          fen,
          depth: topLine?.depth ?? maxDepthSeen,
          sideToMove,
          lines: sortedLines,
          bestMoveUci: bestMoveFromEngine ?? topLine?.uciMoves[0] ?? null,
          score: fallbackScore,
          whiteEp,
        });
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        worker.postMessage('stop');
        cleanup();
        void this.flushReady(worker).finally(() => {
          reject(new DOMException('Analyse abgebrochen', 'AbortError'));
        });
      };

      const onMessage = (event: MessageEvent<string>) => {
        const text = String(event.data ?? '').trim();
        if (!text) return;

        // Sometimes worker bundles multiple lines in one message
        const subLines = text.split('\n');
        for (const rawLine of subLines) {
          const line = rawLine.trim();
          if (line.startsWith('info ')) {
            const parsed = parseUciInfoLine(line, sideToMove);
            if (!parsed || !parsed.score) continue;
            if (parsed.multipv > requestedMultiPv) continue;

            const sanMoves = uciMovesToSan(fen, parsed.pv, 8);
            // Guard against any stale UCI info line from a different position
            if (parsed.pv.length > 0 && sanMoves.length === 0) continue;

            const depth = parsed.depth ?? maxDepthSeen;
            if (depth > maxDepthSeen) {
              maxDepthSeen = depth;
            }
            const whiteEp = scoreToWhiteExpectedPoints(parsed.score, sideToMove);
            const pvLine: PvLine = {
              multipv: parsed.multipv,
              depth,
              score: parsed.score,
              whiteEp,
              uciMoves: parsed.pv.slice(0, 8),
              sanMoves,
            };

            const existing = linesMap.get(parsed.multipv);
            if (!existing || depth >= existing.depth) {
              linesMap.set(parsed.multipv, pvLine);
            }

            if (options.onUpdate && parsed.multipv === 1) {
              options.onUpdate({
                depth: maxDepthSeen,
                lines: sortPvLines(linesMap),
              });
            }
          } else if (line.startsWith('bestmove ')) {
            finish(parseBestMoveLine(line));
            return;
          }
        }
      };

      this.activeAbort = onAbort;
      options.signal?.addEventListener('abort', onAbort, { once: true });
      worker.addEventListener('message', onMessage);

      // Generous safety cap in case WASM misses a stop response
      safetyTimer = window.setTimeout(() => {
        worker.postMessage('stop');
        window.setTimeout(() => finish(null), 500);
      }, options.movetimeMs + 6000);

      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${options.depth} movetime ${options.movetimeMs}`);
    });
    });
  }

  /**
   * Selects a realistic bot move for the given custom Elo configuration.
   * - Elo >= 1320: uses UCI_LimitStrength=true and UCI_Elo=<elo>
   * - Elo < 1320:  maps to Skill Level (0–10), depth (1–6), and picks weighted from MultiPV 5
   */
  public async chooseBotMove(
    fen: string,
    config: BotStrengthConfig,
    signal?: AbortSignal
  ): Promise<string | null> {
    const chess = new Chess(fen);
    const legalMoves = chess.moves({ verbose: true });
    if (legalMoves.length === 0) return null;
    if (legalMoves.length === 1) {
      const m = legalMoves[0];
      return `${m.from}${m.to}${m.promotion ?? ''}`;
    }

    await this.init();
    if (!this.worker) {
      throw new Error('Stockfish-Engine ist nicht initialisiert.');
    }
    if (signal?.aborted) {
      throw new DOMException('Zug abgebrochen', 'AbortError');
    }

    const worker = this.worker;
    const requestedMultiPv = Math.max(1, Math.min(config.multiPv, legalMoves.length));

    if (config.mode === 'uci_elo' && config.uciElo !== null) {
      worker.postMessage('setoption name Skill Level value 20');
      worker.postMessage('setoption name UCI_LimitStrength value true');
      worker.postMessage(`setoption name UCI_Elo value ${config.uciElo}`);
    } else {
      worker.postMessage('setoption name UCI_LimitStrength value false');
      worker.postMessage(`setoption name Skill Level value ${config.skillLevel}`);
    }

    if (requestedMultiPv !== this.currentMultiPv) {
      worker.postMessage(`setoption name MultiPV value ${requestedMultiPv}`);
      this.currentMultiPv = requestedMultiPv;
    }

    const sideToMove: Color = chess.turn();

    return new Promise<string | null>((resolve, reject) => {
      const candidates = new Map<number, string>();
      let settled = false;
      let safetyTimer: number | null = null;

      const cleanup = () => {
        if (safetyTimer !== null) {
          window.clearTimeout(safetyTimer);
          safetyTimer = null;
        }
        worker.removeEventListener('message', onMessage);
        signal?.removeEventListener('abort', onAbort);
        if (this.activeAbort === onAbort) {
          this.activeAbort = null;
        }
      };

      const finish = (bestMoveFromEngine: string | null) => {
        if (settled) return;
        settled = true;
        cleanup();

        if (config.mode === 'skill_level' && candidates.size > 0) {
          const ordered = Array.from(candidates.entries())
            .sort((a, b) => a[0] - b[0])
            .map((entry) => entry[1]);
          const idx = pickSuboptimalMoveIndex(ordered.length, config.candidateWeights);
          resolve(ordered[idx] ?? bestMoveFromEngine ?? ordered[0]);
          return;
        }

        resolve(bestMoveFromEngine ?? candidates.get(1) ?? null);
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        worker.postMessage('stop');
        cleanup();
        reject(new DOMException('Zug abgebrochen', 'AbortError'));
      };

      const onMessage = (event: MessageEvent<string>) => {
        const text = String(event.data ?? '').trim();
        if (!text) return;
        for (const rawLine of text.split('\n')) {
          const line = rawLine.trim();
          if (line.startsWith('info ')) {
            const parsed = parseUciInfoLine(line, sideToMove);
            if (parsed && parsed.pv[0] && parsed.multipv <= requestedMultiPv) {
              candidates.set(parsed.multipv, parsed.pv[0]);
            }
          } else if (line.startsWith('bestmove ')) {
            finish(parseBestMoveLine(line));
            return;
          }
        }
      };

      this.activeAbort = onAbort;
      signal?.addEventListener('abort', onAbort, { once: true });
      worker.addEventListener('message', onMessage);

      safetyTimer = window.setTimeout(() => {
        worker.postMessage('stop');
        window.setTimeout(() => finish(null), 500);
      }, config.movetimeMs + 4000);

      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${config.depth} movetime ${config.movetimeMs}`);
    });
  }
}

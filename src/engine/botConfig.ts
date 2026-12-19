import type { TimeControlId } from '../lib/supabase';

export const MIN_BOT_ELO = 100;
export const MAX_BOT_ELO = 3190;
export const UCI_ELO_THRESHOLD = 1320;

export interface BotStrengthConfig {
  elo: number;
  mode: 'uci_elo' | 'skill_level';
  uciLimitStrength: boolean;
  uciElo: number | null;
  skillLevel: number;
  depth: number;
  movetimeMs: number;
  multiPv: number;
  /** Probability weights for picking rank 0..4 from MultiPV 5 candidates (beginner mode) */
  candidateWeights: number[];
  /** Natural thinking delay window in milliseconds */
  minThinkMs: number;
  maxThinkMs: number;
}

/**
 * Accepts only strict integer digits (no decimals, signs, or letters).
 */
export function sanitizeIntegerEloInput(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

/**
 * Validates a custom integer bot Elo strictly in [100, 3190].
 */
export function parseBotElo(raw: string): { value: number | null; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, error: 'Bitte gib eine Elo-Zahl als Ganzzahl ein.' };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: 'Nur ganze Zahlen ohne Kommastellen erlaubt.' };
  }
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(num) || num < MIN_BOT_ELO || num > MAX_BOT_ELO) {
    return {
      value: null,
      error: `Bitte wähle eine Elo zwischen ${MIN_BOT_ELO} und ${MAX_BOT_ELO}.`,
    };
  }
  return { value: num, error: null };
}

/**
 * Computes the Stockfish configuration for any integer Elo between 100 and 3190:
 * - >= 1320: uses UCI_LimitStrength=true and UCI_Elo=<elo>
 * - < 1320:  maps to Skill Level (0–10), caps depth (1–6), and requests MultiPV 5
 *            to deliberately pick weaker legal moves realistically.
 */
export function getBotStrengthConfig(eloInput: number): BotStrengthConfig {
  const elo = Math.max(MIN_BOT_ELO, Math.min(MAX_BOT_ELO, Math.round(eloInput)));

  if (elo >= UCI_ELO_THRESHOLD) {
    const t = (elo - UCI_ELO_THRESHOLD) / (MAX_BOT_ELO - UCI_ELO_THRESHOLD);
    const depth = Math.round(8 + t * 10); // depth 8..18
    const movetimeMs = Math.round(450 + t * 750); // 450..1200ms
    return {
      elo,
      mode: 'uci_elo',
      uciLimitStrength: true,
      uciElo: elo,
      skillLevel: 20,
      depth,
      movetimeMs,
      multiPv: 1,
      candidateWeights: [1],
      minThinkMs: 420,
      maxThinkMs: 1150,
    };
  }

  // Beginner / sub-1320 calibration: normalized [0..1] across 100..1319
  const t = (elo - MIN_BOT_ELO) / (UCI_ELO_THRESHOLD - 1 - MIN_BOT_ELO);
  const skillLevel = Math.round(t * 10); // 0..10
  const depth = Math.max(1, Math.min(6, Math.round(1 + t * 5))); // 1..6
  const movetimeMs = Math.round(120 + t * 280);

  // Realistic suboptimal move distribution over MultiPV 5 (index 0 = best, 4 = 5th best)
  let candidateWeights: number[];
  if (elo < 450) {
    candidateWeights = [0.12, 0.16, 0.22, 0.25, 0.25];
  } else if (elo < 750) {
    candidateWeights = [0.24, 0.22, 0.22, 0.18, 0.14];
  } else if (elo < 1050) {
    candidateWeights = [0.42, 0.24, 0.16, 0.11, 0.07];
  } else {
    candidateWeights = [0.60, 0.22, 0.10, 0.05, 0.03];
  }

  return {
    elo,
    mode: 'skill_level',
    uciLimitStrength: false,
    uciElo: null,
    skillLevel,
    depth,
    movetimeMs,
    multiPv: 5,
    candidateWeights,
    minThinkMs: 400,
    maxThinkMs: 950,
  };
}

/**
 * Picks a candidate index from `0..availableCount-1` according to weighted probabilities.
 * Pass `rand` in [0, 1) for deterministic unit testing.
 */
export function pickSuboptimalMoveIndex(
  availableCount: number,
  weights: number[],
  rand: number = Math.random()
): number {
  if (availableCount <= 1) return 0;
  const activeWeights = weights.slice(0, availableCount);
  const sum = activeWeights.reduce((acc, w) => acc + Math.max(0, w), 0);
  if (sum <= 0) return 0;

  let threshold = Math.max(0, Math.min(0.999999, rand)) * sum;
  for (let i = 0; i < activeWeights.length; i++) {
    threshold -= Math.max(0, activeWeights[i]);
    if (threshold <= 0) return i;
  }
  return activeWeights.length - 1;
}

export type PlayerMoveQuality = 'strong' | 'good' | 'neutral' | 'weak';

export interface AdaptiveBotThinkInput {
  ply: number;
  timeControl: TimeControlId;
  botClockMs: number | null;
  legalMovesCount: number;
  inCheck: boolean;
  lastMoveWasCapture: boolean;
  lastMoveWasCheck: boolean;
  hasQueens: boolean;
  playerMoveQuality: PlayerMoveQuality;
}

/**
 * Maps EP loss of the player's last move to how challenging the reply feels.
 */
export function classifyPlayerMoveQualityFromEpLoss(
  epLoss: number,
  wasEngineBest: boolean
): PlayerMoveQuality {
  if (wasEngineBest || epLoss <= 0.015) return 'strong';
  if (epLoss <= 0.045) return 'good';
  if (epLoss <= 0.10) return 'neutral';
  return 'weak';
}

/**
 * Computes human-like adaptive thinking time for the bot:
 * - Forced moves (1 legal reply) or critical low clock (< 5s) are played swiftly.
 * - Thinks noticeably longer when the human played a strong/good move or in complex middlegame positions.
 * - Scales smoothly by time control (Bullet faster, Rapid/No-clock deeper reflection).
 * Pass `rand` in [0, 1) for deterministic testing.
 */
export function calculateAdaptiveBotThinkMs(
  input: AdaptiveBotThinkInput,
  rand: number = Math.random()
): number {
  const clampedRand = Math.max(0, Math.min(0.999999, rand));

  // Low-clock bullet panic safety
  if (input.botClockMs !== null && input.botClockMs <= 5_000) {
    return Math.round(180 + clampedRand * 220);
  }

  // Forced single reply or instant recaptures
  if (input.legalMovesCount <= 1) {
    return Math.round(280 + clampedRand * 320);
  }

  // Base pacing by time control
  let baseMin = 900;
  let baseMax = 2100;
  if (input.timeControl === '1+0') {
    baseMin = 350;
    baseMax = 850;
  } else if (input.timeControl === '3+2') {
    baseMin = 650;
    baseMax = 1450;
  } else if (input.timeControl === 'none') {
    baseMin = 1100;
    baseMax = 2500;
  }

  // Early opening moves are played a bit quicker
  const openingFactor = input.ply < 6 ? 0.65 : 1.0;

  // Player move quality multiplier: strong human moves force deeper thought
  let qualityMult = 1.0;
  switch (input.playerMoveQuality) {
    case 'strong':
      qualityMult = 1.55;
      break;
    case 'good':
      qualityMult = 1.25;
      break;
    case 'neutral':
      qualityMult = 1.0;
      break;
    case 'weak':
      qualityMult = 0.72;
      break;
  }

  // Complexity bonus (many legal choices, queens on board, checks/captures)
  let complexityMult = 1.0;
  if (input.legalMovesCount >= 26) complexityMult += 0.14;
  if (input.hasQueens) complexityMult += 0.10;
  if (input.inCheck || input.lastMoveWasCheck) complexityMult += 0.12;
  else if (input.lastMoveWasCapture) complexityMult += 0.08;

  const rawMs =
    (baseMin + clampedRand * (baseMax - baseMin)) *
    openingFactor *
    qualityMult *
    complexityMult;

  // Never spend more than 12% of remaining clock on a single move
  const clockCap =
    input.botClockMs !== null ? Math.max(300, input.botClockMs * 0.12) : 6_500;

  return Math.round(Math.min(clockCap, Math.max(300, rawMs)));
}

/**
 * Returns a natural thinking delay between `minThinkMs` and `maxThinkMs`.
 */
export function getNaturalThinkDelayMs(config: BotStrengthConfig): number {
  const span = Math.max(0, config.maxThinkMs - config.minThinkMs);
  return Math.round(config.minThinkMs + Math.random() * span);
}

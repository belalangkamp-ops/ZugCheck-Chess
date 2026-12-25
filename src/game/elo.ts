import type { Color } from 'chess.js';
import type { ProfileRow } from '../lib/supabase';

export const DEFAULT_ELO = 1200;
export const MIN_ELO = 100;
export const MAX_ELO = 3500;

export type EloOutcomeScore = 0 | 0.5 | 1;

export function calculateExpectedScore(playerElo: number, opponentElo: number): number {
  return 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
}

export function getEloKFactor(gamesPlayed: number): number {
  if (gamesPlayed < 10) return 40;
  if (gamesPlayed < 30) return 32;
  return 20;
}

export function outcomeToEloScore(
  winner: 'w' | 'b' | 'draw',
  playerColor: Color
): EloOutcomeScore {
  if (winner === 'draw') return 0.5;
  return winner === playerColor ? 1 : 0;
}

export function calculateEloUpdate(params: {
  currentElo: number;
  opponentElo: number;
  gamesPlayed: number;
  outcomeScore: EloOutcomeScore;
}): {
  newElo: number;
  delta: number;
  expectedScore: number;
  kFactor: number;
} {
  const { currentElo, opponentElo, gamesPlayed, outcomeScore } = params;
  const expectedScore = calculateExpectedScore(currentElo, opponentElo);
  const kFactor = getEloKFactor(gamesPlayed);
  const rawNext = Math.round(currentElo + kFactor * (outcomeScore - expectedScore));
  const newElo = Math.max(MIN_ELO, Math.min(MAX_ELO, rawNext));
  return {
    newElo,
    delta: newElo - currentElo,
    expectedScore,
    kFactor,
  };
}

export type ProfileRatingPatch = Pick<
  ProfileRow,
  'elo' | 'games_played' | 'wins' | 'losses' | 'draws'
>;

export function computeNextProfileStats(
  profile: ProfileRatingPatch,
  opponentElo: number,
  outcomeScore: EloOutcomeScore
): { patch: ProfileRatingPatch; delta: number } {
  const { newElo, delta } = calculateEloUpdate({
    currentElo: profile.elo,
    opponentElo,
    gamesPlayed: profile.games_played,
    outcomeScore,
  });

  return {
    patch: {
      elo: newElo,
      games_played: profile.games_played + 1,
      wins: profile.wins + (outcomeScore === 1 ? 1 : 0),
      losses: profile.losses + (outcomeScore === 0 ? 1 : 0),
      draws: profile.draws + (outcomeScore === 0.5 ? 1 : 0),
    },
    delta,
  };
}

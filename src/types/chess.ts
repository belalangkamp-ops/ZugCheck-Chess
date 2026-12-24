export type Color = 'w' | 'b';

export type AnalysisProfileId = 'light' | 'medium' | 'good' | 'deep';

export interface AnalysisProfile {
  id: AnalysisProfileId;
  label: string;
  subtitle: string;
  depth: number;
  movetimeMs: number;
}

export const ANALYSIS_PROFILES: AnalysisProfile[] = [
  {
    id: 'light',
    label: 'Leicht',
    subtitle: 'Schnell-Check',
    depth: 12,
    movetimeMs: 500,
  },
  {
    id: 'medium',
    label: 'Mittel',
    subtitle: 'Standard',
    depth: 15,
    movetimeMs: 1200,
  },
  {
    id: 'good',
    label: 'Gut',
    subtitle: 'Gründlich',
    depth: 18,
    movetimeMs: 2500,
  },
  {
    id: 'deep',
    label: 'Sehr Gut',
    subtitle: 'Deep / Profi',
    depth: 20,
    movetimeMs: 4500,
  },
];

export const DEEP_CHECK_CONFIG = {
  depth: 21,
  movetimeMs: 8000,
  multiPv: 3,
} as const;

export type MoveCategory =
  | 'book'
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder'
  | 'forced';

export interface CategoryMeta {
  id: MoveCategory;
  label: string;
  symbol: string;
  color: string;
  bgTint: string;
  shortRange: string;
}

export const CATEGORY_META: Record<MoveCategory, CategoryMeta> = {
  brilliant: {
    id: 'brilliant',
    label: 'Brillant',
    symbol: '!!',
    color: '#26C2A3',
    bgTint: 'rgba(38, 194, 163, 0.16)',
    shortRange: 'Opfer + stark',
  },
  great: {
    id: 'great',
    label: 'Großartig',
    symbol: '!',
    color: '#5C9BE6',
    bgTint: 'rgba(92, 155, 230, 0.16)',
    shortRange: 'Einziger Zug',
  },
  best: {
    id: 'best',
    label: 'Bester',
    symbol: '★',
    color: '#81B64C',
    bgTint: 'rgba(129, 182, 76, 0.16)',
    shortRange: '0,00',
  },
  excellent: {
    id: 'excellent',
    label: 'Exzellent',
    symbol: '✓',
    color: '#96BC4B',
    bgTint: 'rgba(150, 188, 75, 0.14)',
    shortRange: '0,00 – 0,02',
  },
  good: {
    id: 'good',
    label: 'Gut',
    symbol: '○',
    color: '#8FA38B',
    bgTint: 'rgba(143, 163, 139, 0.14)',
    shortRange: '0,02 – 0,05',
  },
  book: {
    id: 'book',
    label: 'Buchzug',
    symbol: 'B',
    color: '#C29B6B',
    bgTint: 'rgba(194, 155, 107, 0.16)',
    shortRange: 'Theorie',
  },
  forced: {
    id: 'forced',
    label: 'Erzwungen',
    symbol: '→',
    color: '#9AA5B1',
    bgTint: 'rgba(154, 165, 177, 0.16)',
    shortRange: '1 legaler Zug',
  },
  inaccuracy: {
    id: 'inaccuracy',
    label: 'Ungenauigkeit',
    symbol: '?!',
    color: '#F0C15C',
    bgTint: 'rgba(240, 193, 92, 0.16)',
    shortRange: '0,05 – 0,10',
  },
  mistake: {
    id: 'mistake',
    label: 'Fehler',
    symbol: '?',
    color: '#E58F2A',
    bgTint: 'rgba(229, 143, 42, 0.16)',
    shortRange: '0,10 – 0,20',
  },
  miss: {
    id: 'miss',
    label: 'Verpasst',
    symbol: 'X',
    color: '#E06C75',
    bgTint: 'rgba(224, 108, 117, 0.16)',
    shortRange: 'Chance verpasst',
  },
  blunder: {
    id: 'blunder',
    label: 'Patzer',
    symbol: '??',
    color: '#CA3431',
    bgTint: 'rgba(202, 52, 49, 0.20)',
    shortRange: '0,20 – 1,00',
  },
};

export interface ScoreValue {
  /** White-perspective centipawns (null if forced mate) */
  cp: number | null;
  /** White-perspective mate distance (+N = White mates in N, -N = Black mates in N) */
  mate: number | null;
}

export interface PvLine {
  multipv: number;
  depth: number;
  score: ScoreValue;
  /** White expected points [0, 1] */
  whiteEp: number;
  /** Move list in UCI notation */
  uciMoves: string[];
  /** Move list converted to SAN notation */
  sanMoves: string[];
}

export interface PositionEvaluation {
  fen: string;
  depth: number;
  sideToMove: Color;
  lines: PvLine[];
  bestMoveUci: string | null;
  score: ScoreValue;
  whiteEp: number;
}

export interface ParsedMove {
  /** 0-based half-move index (0 = White's 1st move) */
  ply: number;
  moveNumber: number;
  color: Color;
  san: string;
  uci: string;
  from: string;
  to: string;
  promotion?: string;
  fenBefore: string;
  fenAfter: string;
  legalMovesCount: number;
  captured?: string;
  piece: string;
  flags: string;
  openingName?: string;
  /** Remaining clock time in seconds parsed from PGN {[%clk ...]} */
  clockSeconds?: number;
  /** Time spent on this move in seconds */
  timeSpentSeconds?: number;
}

export interface AnalyzedMove extends ParsedMove {
  evalBefore: PositionEvaluation;
  evalAfter: PositionEvaluation;
  /** White-perspective EP before this move */
  whiteEpBefore: number;
  /** White-perspective EP after this move */
  whiteEpAfter: number;
  /** Lost Expected Points from the mover's perspective [0, 1] */
  epLoss: number;
  /** Difference in White-perspective pawns (or null if either side is mate) */
  cpDeltaForMover: number | null;
  category: MoveCategory;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  /** Top PV lines for the position BEFORE the move (so user sees best continuation) */
  topLines: PvLine[];
  /** Deep check result when user clicked „Tiefer prüfen“ */
  deepCheck?: {
    depth: number;
    lines: PvLine[];
    bestMoveUci: string | null;
    bestMoveSan: string | null;
    analyzedAt: number;
  };
}

export interface GameHeaders {
  White: string;
  Black: string;
  WhiteElo?: string;
  BlackElo?: string;
  Event?: string;
  Site?: string;
  Date?: string;
  Result?: string;
  ECO?: string;
  Opening?: string;
  TimeControl?: string;
}

export interface ParsedGame {
  pgn: string;
  headers: GameHeaders;
  initialFen: string;
  moves: ParsedMove[];
  openingName?: string;
  hasClockData?: boolean;
}

export type GamePhaseId = 'opening' | 'middlegame' | 'endgame';

export interface PhaseAccuracyStats {
  accuracy: number | null;
  moveCount: number;
}

export interface SideTimeStats {
  avgSeconds: number | null;
  maxSeconds: number | null;
  maxMoveLabel: string | null;
  maxMovePly: number | null;
  totalSpentSeconds: number;
}

export interface SideSummary {
  accuracy: number;
  estimatedElo: number;
  counts: Record<MoveCategory, number>;
  avgEpLoss: number;
  phases: Record<GamePhaseId, PhaseAccuracyStats>;
  timeStats: SideTimeStats;
}

export interface GameAnalysisSummary {
  white: SideSummary;
  black: SideSummary;
  hasClockData: boolean;
}

export interface ChessAnalysisOptions {
  profileId?: AnalysisProfileId;
  autoStart?: boolean;
}

/**
 * Clean imperative interface for Part 2 (connecting game mode directly to analysis).
 */
export interface ChessAnalysisHandle {
  loadAndAnalyzePGN: (
    pgnString: string,
    profileId?: AnalysisProfileId,
    colorFilter?: Color | 'all'
  ) => Promise<void>;
  loadPGN: (pgnString: string) => boolean;
  cancelAnalysis: () => void;
  goToPly: (ply: number) => void;
  flipBoard: () => void;
}

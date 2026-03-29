/**
 * Shared game contracts used across the runtime, generator, persistence layer,
 * and tests. Keeping these shapes stable is important because progress storage,
 * level generation, and board rendering all depend on them.
 */
export type Axis = 'horizontal' | 'vertical';
export type CampaignSection = 'tutorial' | 'main' | 'plateau';
export type CampaignSource = 'tutorial' | 'legacy' | 'generated';

export interface Point {
  x: number;
  y: number;
}

/**
 * Player-facing endpoint pair for a single color path.
 */
export interface PairDefinition {
  id: string;
  color: string;
  start: Point;
  end: Point;
}

/**
 * Impassable board cell. Walls count as occupied for coverage purposes.
 */
export interface WallDefinition extends Point {}

/**
 * A bridge cell allows one horizontal and one vertical path to occupy the same
 * cell. Orientation controls the visual overpass direction.
 */
export interface BridgeDefinition extends Point {
  orientation: Axis;
}

/**
 * Solver-facing solved path used for generation, validation, and regression tests.
 */
export interface LevelSolutionPath {
  pairId: string;
  color: string;
  cells: Point[];
}

export interface LevelDefinition {
  id: string;
  name: string;
  gridSize: number;
  pairs: PairDefinition[];
  walls: WallDefinition[];
  bridges: BridgeDefinition[];
  difficultyScore: number;
  seed: string;
  campaignSection?: CampaignSection;
  campaignSource?: CampaignSource;
  tutorialLabel?: string;
  solutionPaths?: LevelSolutionPath[];
}

export interface GeneratedLevelSet {
  levels: LevelDefinition[];
  seed: string;
}

export interface ProgressState {
  unlockedLevel: number;
  completedLevelIds: string[];
  lastPlayedLevelId: string | null;
  settings: {
    audioEnabled: boolean;
    musicEnabled: boolean;
  };
}

/**
 * Runtime board state. Completed paths are persisted for the current session,
 * while `dragPath` and `dragColor` describe the in-progress gesture.
 */
export interface GameSessionState {
  completedPaths: Record<string, Point[]>;
  dragPath: Point[] | null;
  dragColor: string | null;
  lastResolvedConflicts: string[];
}

export interface MoveResult {
  session: GameSessionState;
  status: 'idle' | 'ok' | 'invalid' | 'complete';
  reason?: string;
  conflicts?: string[];
}

export interface WinResult {
  won: boolean;
  uncoveredCount: number;
  unconnectedPairs: string[];
}

export interface LevelAnalysis {
  valid: boolean;
  errors: string[];
  occupiedCellCount: number;
  bridgeCrossings: number;
  difficultyScore: number;
  totalTurns: number;
  necessaryTurns: number;
  necessaryTurnRatio: number;
  maxPathLength: number;
  averagePathLength: number;
  bridgePathsWithRequiredTurns: number;
  playableAreaConnected: boolean;
  hasFullWallDivider: boolean;
}

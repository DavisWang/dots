import type {
  Axis,
  GameSessionState,
  LevelDefinition,
  MoveResult,
  Point,
  WinResult
} from './types';
import {
  areAdjacent,
  axisBetween,
  clonePoint,
  getBridgeAt,
  getPairAt,
  getWallAt,
  isEndpointForPair,
  pointKey,
  pointsEqual
} from './utils';

interface PathOccupancy {
  color: string;
  pairId: string;
  cells: Set<string>;
  bridgeAxes: Map<string, Axis>;
}

/**
 * Runtime move validator. This is the source of truth for interaction rules:
 * cardinal-only dragging, bridge straight-through rules, "newest path wins"
 * conflict resolution, and the full-coverage win condition.
 */
export const createSessionState = (): GameSessionState => ({
  completedPaths: {},
  dragPath: null,
  dragColor: null,
  lastResolvedConflicts: []
});

const cloneCompletedPaths = (completedPaths: Record<string, Point[]>): Record<string, Point[]> =>
  Object.fromEntries(
    Object.entries(completedPaths).map(([pairId, cells]) => [pairId, cells.map(clonePoint)])
  );

const buildPathOccupancy = (pairId: string, color: string, cells: Point[], level: LevelDefinition): PathOccupancy => {
  const bridgeAxes = new Map<string, Axis>();
  const occupied = new Set<string>();

  cells.forEach((cell, index) => {
    occupied.add(pointKey(cell));

    const bridge = getBridgeAt(level, cell);
    if (!bridge || index === 0 || index === cells.length - 1) {
      return;
    }

    bridgeAxes.set(pointKey(cell), axisBetween(cells[index - 1], cells[index]));
  });

  return {
    color,
    pairId,
    cells: occupied,
    bridgeAxes
  };
};

const findConflictingPaths = (
  level: LevelDefinition,
  completedPaths: Record<string, Point[]>,
  pairId: string,
  color: string,
  newPath: Point[]
): string[] => {
  const nextOccupancy = buildPathOccupancy(pairId, color, newPath, level);
  const conflicts = new Set<string>();

  Object.entries(completedPaths).forEach(([existingPairId, existingPath]) => {
    if (existingPairId === pairId) {
      return;
    }

    const existingPair = level.pairs.find((pair) => pair.id === existingPairId);
    if (!existingPair) {
      return;
    }

    const existingOccupancy = buildPathOccupancy(
      existingPairId,
      existingPair.color,
      existingPath,
      level
    );

    // Completed paths may share a bridge cell only when they cross on different axes.
    for (const key of nextOccupancy.cells) {
      if (!existingOccupancy.cells.has(key)) {
        continue;
      }

      const [x, y] = key.split(',').map(Number);
      const bridge = getBridgeAt(level, { x, y });

      if (!bridge) {
        conflicts.add(existingPairId);
        break;
      }

      const nextAxis = nextOccupancy.bridgeAxes.get(key);
      const existingAxis = existingOccupancy.bridgeAxes.get(key);

      if (!nextAxis || !existingAxis || nextAxis === existingAxis) {
        conflicts.add(existingPairId);
        break;
      }
    }
  });

  return [...conflicts];
};

const validateBridgeContinuation = (level: LevelDefinition, path: Point[], nextPoint: Point): string | null => {
  const current = path[path.length - 1];
  const currentBridge = getBridgeAt(level, current);

  if (!currentBridge || path.length < 2) {
    return null;
  }

  const previous = path[path.length - 2];
  if (axisBetween(previous, current) !== axisBetween(current, nextPoint)) {
    return 'bridge-turn';
  }

  return null;
};

export const startDrag = (level: LevelDefinition, session: GameSessionState, point: Point): MoveResult => {
  const pair = getPairAt(level, point);
  if (!pair) {
    return { session, status: 'invalid', reason: 'not-endpoint' };
  }

  const completedPaths = cloneCompletedPaths(session.completedPaths);
  delete completedPaths[pair.id];

  return {
    session: {
      completedPaths,
      dragPath: [clonePoint(point)],
      dragColor: pair.id,
      lastResolvedConflicts: []
    },
    status: 'ok'
  };
};

export const validateMove = (level: LevelDefinition, session: GameSessionState, point: Point): MoveResult => {
  if (!session.dragPath || !session.dragColor) {
    return { session, status: 'idle' };
  }

  const dragPath = session.dragPath.map(clonePoint);
  const last = dragPath[dragPath.length - 1];

  if (pointsEqual(last, point)) {
    return { session, status: 'ok' };
  }

  if (dragPath.length > 1 && pointsEqual(dragPath[dragPath.length - 2], point)) {
    return {
      session: {
        ...session,
        dragPath: dragPath.slice(0, -1),
        lastResolvedConflicts: []
      },
      status: 'ok'
    };
  }

  if (!areAdjacent(last, point)) {
    return { session, status: 'invalid', reason: 'non-cardinal' };
  }

  if (getWallAt(level, point)) {
    return { session, status: 'invalid', reason: 'wall' };
  }

  if (dragPath.some((cell) => pointsEqual(cell, point))) {
    return { session, status: 'invalid', reason: 'self-cross' };
  }

  const bridgeError = validateBridgeContinuation(level, dragPath, point);
  if (bridgeError) {
    return { session, status: 'invalid', reason: bridgeError };
  }

  const pair = level.pairs.find((item) => item.id === session.dragColor);
  if (!pair) {
    return { session, status: 'invalid', reason: 'missing-pair' };
  }

  const endpoint = getPairAt(level, point);
  if (endpoint && endpoint.id !== pair.id) {
    return { session, status: 'invalid', reason: 'wrong-endpoint' };
  }

  const nextPath = [...dragPath, clonePoint(point)];
  const completed = endpoint && isEndpointForPair(pair, point);
  if (!completed || pointsEqual(point, dragPath[0])) {
    return {
      session: {
        ...session,
        dragPath: nextPath,
        lastResolvedConflicts: []
      },
      status: 'ok'
    };
  }

  // The newest valid completion takes precedence and clears any older paths it crosses.
  const conflicts = findConflictingPaths(level, session.completedPaths, pair.id, pair.color, nextPath);
  const completedPaths = cloneCompletedPaths(session.completedPaths);
  conflicts.forEach((conflictPairId) => {
    delete completedPaths[conflictPairId];
  });
  completedPaths[pair.id] = nextPath;

  return {
    session: {
      completedPaths,
      dragPath: null,
      dragColor: null,
      lastResolvedConflicts: conflicts
    },
    status: 'complete',
    conflicts
  };
};

export const endDrag = (session: GameSessionState): GameSessionState => {
  if (!session.dragPath) {
    return session;
  }

  return {
    ...session,
    dragPath: null,
    dragColor: null
  };
};

export const resetSession = (): GameSessionState => createSessionState();

export const checkWin = (level: LevelDefinition, session: GameSessionState): WinResult => {
  const occupied = new Set<string>();

  level.pairs.forEach((pair) => {
    occupied.add(pointKey(pair.start));
    occupied.add(pointKey(pair.end));
  });

  Object.values(session.completedPaths).forEach((path) => {
    path.forEach((cell) => {
      occupied.add(pointKey(cell));
    });
  });

  let uncoveredCount = 0;
  for (let y = 0; y < level.gridSize; y += 1) {
    for (let x = 0; x < level.gridSize; x += 1) {
      if (getWallAt(level, { x, y })) {
        continue;
      }

      if (!occupied.has(pointKey({ x, y }))) {
        uncoveredCount += 1;
      }
    }
  }

  const unconnectedPairs = level.pairs
    .filter((pair) => !session.completedPaths[pair.id])
    .map((pair) => pair.id);

  return {
    won: uncoveredCount === 0 && unconnectedPairs.length === 0,
    uncoveredCount,
    unconnectedPairs
  };
};

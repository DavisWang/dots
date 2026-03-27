import type { Axis, LevelAnalysis, LevelDefinition, LevelSolutionPath, Point } from './types';
import {
  areAdjacent,
  axisBetween,
  getBridgeAt,
  getPairAt,
  getPairById,
  getWallAt,
  pathTurnCount,
  pointKey,
  pointsEqual
} from './utils';

interface OccupancyRecord {
  axis?: Axis;
  pairId: string;
}

interface TurnMetrics {
  bridgePathsWithRequiredTurns: number;
  necessaryTurns: number;
  nonStraightPathCount: number;
  spaceFillingTurns: number;
  totalTurns: number;
}

const cardinalNeighbors = (point: Point, gridSize: number): Point[] =>
  [
    { x: point.x + 1, y: point.y },
    { x: point.x - 1, y: point.y },
    { x: point.x, y: point.y + 1 },
    { x: point.x, y: point.y - 1 }
  ].filter((neighbor) => neighbor.x >= 0 && neighbor.y >= 0 && neighbor.x < gridSize && neighbor.y < gridSize);

const wallKeySet = (walls: Point[]): Set<string> => new Set(walls.map(pointKey));

/**
 * Largest contiguous wall chain. Generator selection and tests use this to
 * distinguish meaningful wall structures from decorative clutter.
 */
export const largestWallChain = (walls: Point[]): number => {
  const wallKeys = wallKeySet(walls);
  const visited = new Set<string>();
  let largest = 0;

  walls.forEach((wall) => {
    const startKey = pointKey(wall);
    if (visited.has(startKey)) {
      return;
    }

    const queue = [wall];
    visited.add(startKey);
    let size = 0;

    while (queue.length > 0) {
      const current = queue.shift() as Point;
      size += 1;
      [
        { x: current.x + 1, y: current.y },
        { x: current.x - 1, y: current.y },
        { x: current.x, y: current.y + 1 },
        { x: current.x, y: current.y - 1 }
      ].forEach((neighbor) => {
        const neighborKey = pointKey(neighbor);
        if (!wallKeys.has(neighborKey) || visited.has(neighborKey)) {
          return;
        }
        visited.add(neighborKey);
        queue.push(neighbor);
      });
    }

    largest = Math.max(largest, size);
  });

  return largest;
};

/**
 * Full-width or full-height wall dividers are the trivial pattern the user
 * explicitly asked us to stop emitting.
 */
export const hasFullWallDivider = (level: Pick<LevelDefinition, 'gridSize' | 'walls'>): boolean => {
  const wallKeys = wallKeySet(level.walls);

  for (let y = 0; y < level.gridSize; y += 1) {
    let complete = true;
    for (let x = 0; x < level.gridSize; x += 1) {
      if (!wallKeys.has(pointKey({ x, y }))) {
        complete = false;
        break;
      }
    }
    if (complete) {
      return true;
    }
  }

  for (let x = 0; x < level.gridSize; x += 1) {
    let complete = true;
    for (let y = 0; y < level.gridSize; y += 1) {
      if (!wallKeys.has(pointKey({ x, y }))) {
        complete = false;
        break;
      }
    }
    if (complete) {
      return true;
    }
  }

  return false;
};

/**
 * Walls may shape the puzzle, but they are not allowed to split the playable
 * grid into disconnected islands.
 */
export const isPlayableAreaConnected = (level: Pick<LevelDefinition, 'gridSize' | 'walls'>): boolean => {
  const wallKeys = wallKeySet(level.walls);
  const playable: Point[] = [];

  for (let y = 0; y < level.gridSize; y += 1) {
    for (let x = 0; x < level.gridSize; x += 1) {
      const cell = { x, y };
      if (!wallKeys.has(pointKey(cell))) {
        playable.push(cell);
      }
    }
  }

  if (playable.length <= 1) {
    return true;
  }

  const queue = [playable[0]];
  const visited = new Set<string>([pointKey(playable[0])]);

  while (queue.length > 0) {
    const current = queue.shift() as Point;
    cardinalNeighbors(current, level.gridSize).forEach((neighbor) => {
      const neighborKey = pointKey(neighbor);
      if (wallKeys.has(neighborKey) || visited.has(neighborKey)) {
        return;
      }
      visited.add(neighborKey);
      queue.push(neighbor);
    });
  }

  return visited.size === playable.length;
};

/**
 * Analyzer responsibilities:
 * - reject invalid shipped/generated content
 * - verify bridge usage rules
 * - score relative complexity so generated levels can be ordered deterministically
 */
const validateSolutionPath = (level: LevelDefinition, path: LevelSolutionPath): string[] => {
  const errors: string[] = [];
  const pair = getPairById(level, path.pairId);

  if (!pair) {
    return [`Missing pair definition for ${path.pairId}`];
  }

  if (path.cells.length < 2) {
    return [`Path ${path.pairId} is too short`];
  }

  if (!pointsEqual(path.cells[0], pair.start) || !pointsEqual(path.cells[path.cells.length - 1], pair.end)) {
    errors.push(`Path ${path.pairId} endpoints do not match pair endpoints`);
  }

  const seen = new Set<string>();
  path.cells.forEach((cell, index) => {
    const key = pointKey(cell);
    if (seen.has(key)) {
      errors.push(`Path ${path.pairId} self-overlaps at ${key}`);
    }
    seen.add(key);

    if (getWallAt(level, cell)) {
      errors.push(`Path ${path.pairId} enters a wall at ${key}`);
    }

    const endpoint = getPairAt(level, cell);
    if (endpoint && endpoint.id !== path.pairId) {
      errors.push(`Path ${path.pairId} touches endpoint for ${endpoint.id}`);
    }

    if (index > 0 && !areAdjacent(path.cells[index - 1], cell)) {
      errors.push(`Path ${path.pairId} has non-cardinal step at ${key}`);
    }
  });

  for (let index = 1; index < path.cells.length - 1; index += 1) {
    const bridge = getBridgeAt(level, path.cells[index]);
    if (!bridge) {
      continue;
    }

    const entryAxis = axisBetween(path.cells[index - 1], path.cells[index]);
    const exitAxis = axisBetween(path.cells[index], path.cells[index + 1]);
    if (entryAxis !== exitAxis) {
      errors.push(`Path ${path.pairId} turns on bridge ${pointKey(path.cells[index])}`);
    }
  }

  return errors;
};

const openDegree = (level: LevelDefinition, point: Point): number =>
  cardinalNeighbors(point, level.gridSize).filter((neighbor) => !getWallAt(level, neighbor)).length;

const adjacentToRealConstraint = (level: LevelDefinition, point: Point): boolean => {
  if (point.x === 0 || point.y === 0 || point.x === level.gridSize - 1 || point.y === level.gridSize - 1) {
    return true;
  }

  if (getBridgeAt(level, point)) {
    return true;
  }

  return cardinalNeighbors(point, level.gridSize).some((neighbor) => getWallAt(level, neighbor));
};

const continuationBlocked = (
  level: LevelDefinition,
  cell: Point,
  direction: Point,
  pathKeySet: Set<string>,
  allPathKeys: Set<string>
): boolean => {
  const target = { x: cell.x + direction.x, y: cell.y + direction.y };
  if (target.x < 0 || target.y < 0 || target.x >= level.gridSize || target.y >= level.gridSize) {
    return true;
  }

  if (getWallAt(level, target)) {
    return true;
  }

  const endpoint = getPairAt(level, target);
  if (endpoint && !pathKeySet.has(pointKey(target))) {
    return true;
  }

  if (allPathKeys.has(pointKey(target)) && !pathKeySet.has(pointKey(target))) {
    return true;
  }

  return false;
};

const necessaryTurnsForPath = (
  level: LevelDefinition,
  path: LevelSolutionPath,
  allPathKeys: Set<string>
): { bridgeTurnsOutsideCrossing: number; necessary: number; turns: number; spaceFilling: number } => {
  const pathKeys = new Set(path.cells.map(pointKey));
  let necessary = 0;
  let turns = 0;
  let spaceFilling = 0;
  let bridgeTurnsOutsideCrossing = 0;
  const usesBridge = path.cells.some((cell) => Boolean(getBridgeAt(level, cell)));

  for (let index = 1; index < path.cells.length - 1; index += 1) {
    const previous = path.cells[index - 1];
    const current = path.cells[index];
    const next = path.cells[index + 1];
    const incomingAxis = axisBetween(previous, current);
    const outgoingAxis = axisBetween(current, next);

    if (incomingAxis === outgoingAxis) {
      continue;
    }

    turns += 1;

    const incomingDirection = { x: current.x - previous.x, y: current.y - previous.y };
    const outgoingDirection = { x: next.x - current.x, y: next.y - current.y };
    const incomingStraightBlocked = continuationBlocked(level, current, incomingDirection, pathKeys, allPathKeys);
    const outgoingStraightBlocked = continuationBlocked(
      level,
      current,
      { x: -outgoingDirection.x, y: -outgoingDirection.y },
      pathKeys,
      allPathKeys
    );
    const constrainedByGeometry =
      incomingStraightBlocked ||
      outgoingStraightBlocked ||
      openDegree(level, current) <= 2 ||
      adjacentToRealConstraint(level, current);

    if (constrainedByGeometry) {
      necessary += 1;
      if (usesBridge && !getBridgeAt(level, current) && !getBridgeAt(level, previous) && !getBridgeAt(level, next)) {
        bridgeTurnsOutsideCrossing += 1;
      }
    } else {
      spaceFilling += 1;
    }
  }

  return {
    bridgeTurnsOutsideCrossing,
    necessary,
    turns,
    spaceFilling
  };
};

const turnMetricsForLevel = (level: LevelDefinition, solutionPaths: LevelSolutionPath[]): TurnMetrics => {
  const allPathKeys = new Set<string>();
  solutionPaths.forEach((path) => path.cells.forEach((cell) => allPathKeys.add(pointKey(cell))));

  return solutionPaths.reduce<TurnMetrics>(
    (metrics, path) => {
      const turns = pathTurnCount(path.cells);
      const pathMetrics = necessaryTurnsForPath(level, path, allPathKeys);
      const usesBridge = path.cells.some((cell) => Boolean(getBridgeAt(level, cell)));

      return {
        totalTurns: metrics.totalTurns + turns,
        necessaryTurns: metrics.necessaryTurns + pathMetrics.necessary,
        spaceFillingTurns: metrics.spaceFillingTurns + pathMetrics.spaceFilling,
        nonStraightPathCount: metrics.nonStraightPathCount + (turns > 0 ? 1 : 0),
        bridgePathsWithRequiredTurns:
          metrics.bridgePathsWithRequiredTurns + (usesBridge && pathMetrics.bridgeTurnsOutsideCrossing >= 2 ? 1 : 0)
      };
    },
    {
      totalTurns: 0,
      necessaryTurns: 0,
      spaceFillingTurns: 0,
      nonStraightPathCount: 0,
      bridgePathsWithRequiredTurns: 0
    }
  );
};

const difficultyForLevel = (
  level: LevelDefinition,
  solutionPaths: LevelSolutionPath[],
  bridgeCrossings: number,
  occupiedCellCount: number
): Omit<
  LevelAnalysis,
  'bridgeCrossings' | 'difficultyScore' | 'errors' | 'occupiedCellCount' | 'playableAreaConnected' | 'valid' | 'hasFullWallDivider'
> & { difficultyScore: number } => {
  const pathLengths = solutionPaths.map((path) => path.cells.length);
  const averagePathLength = pathLengths.length
    ? pathLengths.reduce((sum, length) => sum + length, 0) / pathLengths.length
    : 0;
  const maxPathLength = pathLengths.length ? Math.max(...pathLengths) : 0;
  const minPathLength = pathLengths.length ? Math.min(...pathLengths) : 0;
  const shortPathCount = pathLengths.filter((length) => length <= 3).length;
  const totalDistance = level.pairs.reduce(
    (sum, pair) => sum + Math.abs(pair.start.x - pair.end.x) + Math.abs(pair.start.y - pair.end.y),
    0
  );
  const wallChainBonus = largestWallChain(level.walls);
  const turnMetrics = turnMetricsForLevel(level, solutionPaths);
  const necessaryTurnRatio = turnMetrics.totalTurns === 0 ? 0 : turnMetrics.necessaryTurns / turnMetrics.totalTurns;
  const multiBridgeBonus = level.bridges.length > 1 ? level.bridges.length * 95 : 0;

  return {
    averagePathLength,
    bridgePathsWithRequiredTurns: turnMetrics.bridgePathsWithRequiredTurns,
    difficultyScore:
      level.gridSize * 1000 +
      level.pairs.length * 140 +
      level.walls.length * 18 +
      wallChainBonus * 38 +
      level.bridges.length * 55 +
      multiBridgeBonus +
      bridgeCrossings * 80 +
      occupiedCellCount * 4 +
      averagePathLength * 30 +
      maxPathLength * 18 +
      turnMetrics.totalTurns * 8 +
      turnMetrics.necessaryTurns * 54 +
      necessaryTurnRatio * 260 +
      turnMetrics.nonStraightPathCount * 34 +
      turnMetrics.bridgePathsWithRequiredTurns * 75 +
      totalDistance * 6 +
      (maxPathLength - minPathLength) * 3 -
      shortPathCount * 18 -
      turnMetrics.spaceFillingTurns * 28,
    maxPathLength,
    necessaryTurns: turnMetrics.necessaryTurns,
    necessaryTurnRatio,
    totalTurns: turnMetrics.totalTurns
  };
};

export const analyzeLevel = (level: LevelDefinition): LevelAnalysis => {
  const errors: string[] = [];
  const occupancy = new Map<string, OccupancyRecord[]>();
  const solutionPaths = level.solutionPaths ?? [];
  const playableAreaConnected = isPlayableAreaConnected(level);
  const fullWallDivider = hasFullWallDivider(level);

  if (solutionPaths.length !== level.pairs.length) {
    errors.push('Solution path count does not match pair count');
  }

  if (!playableAreaConnected) {
    errors.push('Walls must leave the playable grid connected');
  }

  if (fullWallDivider) {
    errors.push('Wall layout contains a full divider line');
  }

  solutionPaths.forEach((path) => {
    errors.push(...validateSolutionPath(level, path));

    path.cells.forEach((cell, index) => {
      const key = pointKey(cell);
      const records = occupancy.get(key) ?? [];
      const bridge = getBridgeAt(level, cell);
      const axis =
        bridge && index > 0 && index < path.cells.length - 1
          ? axisBetween(path.cells[index - 1], path.cells[index])
          : undefined;

      records.push({
        axis,
        pairId: path.pairId
      });
      occupancy.set(key, records);
    });
  });

  let bridgeCrossings = 0;
  level.bridges.forEach((bridge) => {
    const key = pointKey(bridge);
    const records = occupancy.get(key) ?? [];

    if (records.length !== 2) {
      errors.push(`Bridge at ${key} must be used by exactly two paths`);
      return;
    }

    const uniqueAxes = new Set(records.map((record) => record.axis));
    if (uniqueAxes.size !== 2) {
      errors.push(`Bridge at ${key} must be crossed by orthogonal paths`);
      return;
    }

    bridgeCrossings += 1;
  });

  occupancy.forEach((records, key) => {
    if (records.length <= 1) {
      return;
    }

    const [x, y] = key.split(',').map(Number);
    const bridge = getBridgeAt(level, { x, y });
    if (!bridge) {
      errors.push(`Non-bridge overlap at ${key}`);
      return;
    }

    const uniqueAxes = new Set(records.map((record) => record.axis));
    if (records.length > 2 || uniqueAxes.size !== 2) {
      errors.push(`Invalid bridge overlap at ${key}`);
    }
  });

  let occupiedCellCount = 0;
  for (let y = 0; y < level.gridSize; y += 1) {
    for (let x = 0; x < level.gridSize; x += 1) {
      const cell = { x, y };
      if (getWallAt(level, cell)) {
        continue;
      }

      if (!occupancy.has(pointKey(cell)) && !getPairAt(level, cell)) {
        errors.push(`Uncovered playable cell at ${x},${y}`);
      } else if (occupancy.has(pointKey(cell)) || getPairAt(level, cell)) {
        occupiedCellCount += 1;
      }
    }
  }

  const metrics = difficultyForLevel(level, solutionPaths, bridgeCrossings, occupiedCellCount);

  return {
    valid: errors.length === 0,
    errors,
    occupiedCellCount,
    bridgeCrossings,
    difficultyScore: metrics.difficultyScore,
    totalTurns: metrics.totalTurns,
    necessaryTurns: metrics.necessaryTurns,
    necessaryTurnRatio: metrics.necessaryTurnRatio,
    maxPathLength: metrics.maxPathLength,
    averagePathLength: metrics.averagePathLength,
    bridgePathsWithRequiredTurns: metrics.bridgePathsWithRequiredTurns,
    playableAreaConnected,
    hasFullWallDivider: fullWallDivider
  };
};

export const verifySolutionCoverage = (level: LevelDefinition): boolean => analyzeLevel(level).valid;

/**
 * Convenience wrapper used by both the generator and tests so solution paths are
 * always represented consistently.
 */
export const pathFromCells = (pairId: string, color: string, cells: Point[]): LevelSolutionPath => ({
  pairId,
  color,
  cells
});

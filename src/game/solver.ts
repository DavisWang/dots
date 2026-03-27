import type { LevelAnalysis, LevelDefinition, LevelSolutionPath, Point } from './types';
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
  axis?: 'horizontal' | 'vertical';
  pairId: string;
}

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

const difficultyForLevel = (
  level: LevelDefinition,
  solutionPaths: LevelSolutionPath[],
  bridgeCrossings: number,
  occupiedCellCount: number
): number => {
  const pathLengths = solutionPaths.map((path) => path.cells.length);
  const totalTurns = solutionPaths.reduce((sum, path) => sum + pathTurnCount(path.cells), 0);
  const maxLength = pathLengths.length ? Math.max(...pathLengths) : 0;
  const minLength = pathLengths.length ? Math.min(...pathLengths) : 0;
  const shortPathCount = pathLengths.filter((length) => length <= 3).length;
  const totalDistance = level.pairs.reduce(
    (sum, pair) => sum + Math.abs(pair.start.x - pair.end.x) + Math.abs(pair.start.y - pair.end.y),
    0
  );

  return (
    level.gridSize * 1000 +
    level.pairs.length * 140 +
    level.walls.length * 55 +
    level.bridges.length * 35 +
    bridgeCrossings * 45 +
    occupiedCellCount * 3 +
    totalTurns * 18 +
    totalDistance * 7 +
    (maxLength - minLength) * 6 +
    shortPathCount * 9
  );
};

export const analyzeLevel = (level: LevelDefinition): LevelAnalysis => {
  const errors: string[] = [];
  const occupancy = new Map<string, OccupancyRecord[]>();
  const solutionPaths = level.solutionPaths ?? [];

  if (solutionPaths.length !== level.pairs.length) {
    errors.push('Solution path count does not match pair count');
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

  return {
    valid: errors.length === 0,
    errors,
    occupiedCellCount,
    bridgeCrossings,
    difficultyScore: difficultyForLevel(level, solutionPaths, bridgeCrossings, occupiedCellCount)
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

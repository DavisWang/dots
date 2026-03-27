import { describe, expect, test } from 'vitest';
import { generateLevels } from '../game/levels';
import { analyzeLevel } from '../game/solver';
import { checkWin, createSessionState, endDrag, startDrag, validateMove } from '../game/session';
import type { LevelDefinition } from '../game/types';
import { pathTurnCount, pointKey } from '../game/utils';

const crossingLevel: LevelDefinition = {
  id: 'crossing-level',
  name: 'crossing level',
  gridSize: 3,
  difficultyScore: 0,
  seed: 'crossing',
  walls: [],
  bridges: [{ x: 1, y: 1, orientation: 'horizontal' }],
  pairs: [
    {
      id: 'red',
      color: '#ff6b6b',
      start: { x: 0, y: 1 },
      end: { x: 2, y: 1 }
    },
    {
      id: 'blue',
      color: '#4cc9f0',
      start: { x: 1, y: 0 },
      end: { x: 1, y: 2 }
    }
  ]
};

const wallLevel: LevelDefinition = {
  ...crossingLevel,
  id: 'wall-level',
  name: 'wall level',
  walls: [{ x: 1, y: 0 }]
};

const wrongEndpointLevel: LevelDefinition = {
  id: 'wrong-endpoint-level',
  name: 'wrong endpoint level',
  gridSize: 3,
  difficultyScore: 0,
  seed: 'wrong-endpoint',
  walls: [],
  bridges: [],
  pairs: [
    {
      id: 'red',
      color: '#ff6b6b',
      start: { x: 0, y: 1 },
      end: { x: 2, y: 1 }
    },
    {
      id: 'blue',
      color: '#4cc9f0',
      start: { x: 1, y: 0 },
      end: { x: 1, y: 2 }
    }
  ]
};

const loopLevel: LevelDefinition = {
  id: 'loop-level',
  name: 'loop level',
  gridSize: 4,
  difficultyScore: 0,
  seed: 'loop',
  walls: [],
  bridges: [],
  pairs: [
    {
      id: 'red',
      color: '#ff6b6b',
      start: { x: 0, y: 0 },
      end: { x: 3, y: 3 }
    }
  ]
};

const conflictLevel: LevelDefinition = {
  id: 'conflict-level',
  name: 'conflict level',
  gridSize: 4,
  difficultyScore: 0,
  seed: 'conflict',
  walls: [],
  bridges: [],
  pairs: [
    {
      id: 'red',
      color: '#ff6b6b',
      start: { x: 0, y: 0 },
      end: { x: 3, y: 0 }
    },
    {
      id: 'blue',
      color: '#4cc9f0',
      start: { x: 0, y: 3 },
      end: { x: 3, y: 3 }
    }
  ]
};

const largestWallChain = (level: LevelDefinition): number => {
  const wallKeys = new Set(level.walls.map(pointKey));
  const visited = new Set<string>();
  let largest = 0;

  level.walls.forEach((wall) => {
    const startKey = pointKey(wall);
    if (visited.has(startKey)) {
      return;
    }

    const queue = [wall];
    visited.add(startKey);
    let size = 0;

    while (queue.length > 0) {
      const current = queue.shift() as { x: number; y: number };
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

const isOldCenteredBridgeTopology = (level: LevelDefinition): boolean => {
  if (level.bridges.length !== 1) {
    return false;
  }

  const bridge = level.bridges[0];
  const center = Math.floor(level.gridSize / 2);
  if (bridge.x !== center || bridge.y !== center) {
    return false;
  }

  const paths = level.solutionPaths ?? [];
  const fullHorizontal = paths.some(
    (path) => path.cells.length === level.gridSize && path.cells.every((cell) => cell.y === bridge.y)
  );
  const fullVertical = paths.some(
    (path) => path.cells.length === level.gridSize && path.cells.every((cell) => cell.x === bridge.x)
  );

  return fullHorizontal && fullVertical;
};

const median = (values: number[]): number => {
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)];
};

const pairBandByGrid: Record<number, { min: number; max: number }> = {
  3: { min: 2, max: 3 },
  4: { min: 2, max: 5 },
  5: { min: 3, max: 6 },
  6: { min: 4, max: 8 },
  7: { min: 5, max: 9 },
  8: { min: 6, max: 10 }
};

describe('game rules', () => {
  test('rejects non-cardinal movement', () => {
    let session = createSessionState();
    session = startDrag(crossingLevel, session, { x: 0, y: 1 }).session;
    const result = validateMove(crossingLevel, session, { x: 1, y: 2 });
    expect(result.status).toBe('invalid');
    expect(result.reason).toBe('non-cardinal');
  });

  test('rejects self-crossing', () => {
    let session = createSessionState();
    session = startDrag(loopLevel, session, { x: 0, y: 0 }).session;
    session = validateMove(loopLevel, session, { x: 1, y: 0 }).session;
    session = validateMove(loopLevel, session, { x: 1, y: 1 }).session;
    session = validateMove(loopLevel, session, { x: 0, y: 1 }).session;
    const second = validateMove(loopLevel, session, { x: 0, y: 0 });

    expect(second.status).toBe('invalid');
    expect(second.reason).toBe('self-cross');
  });

  test('rejects wrong-color endpoints', () => {
    let session = createSessionState();
    session = startDrag(wrongEndpointLevel, session, { x: 0, y: 1 }).session;
    session = validateMove(wrongEndpointLevel, session, { x: 1, y: 1 }).session;
    const result = validateMove(wrongEndpointLevel, session, { x: 1, y: 0 });
    expect(result.status).toBe('invalid');
    expect(result.reason).toBe('wrong-endpoint');
  });

  test('removes incomplete path on lift', () => {
    let session = createSessionState();
    session = startDrag(crossingLevel, session, { x: 0, y: 1 }).session;
    session = validateMove(crossingLevel, session, { x: 1, y: 1 }).session;

    const ended = endDrag(session);
    expect(ended.dragPath).toBeNull();
    expect(Object.keys(ended.completedPaths)).toHaveLength(0);
  });

  test('newest completed path invalidates older conflicting paths', () => {
    const seeded = {
      completedPaths: {
        blue: [
          { x: 0, y: 3 },
          { x: 0, y: 2 },
          { x: 1, y: 2 },
          { x: 2, y: 2 },
          { x: 3, y: 2 },
          { x: 3, y: 3 }
        ]
      },
      dragPath: null,
      dragColor: null,
      lastResolvedConflicts: []
    };

    let session = startDrag(conflictLevel, seeded, { x: 0, y: 0 }).session;
    [
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 1 },
      { x: 3, y: 0 }
    ].forEach((point) => {
      session = validateMove(conflictLevel, session, point).session;
    });

    expect(session.completedPaths.red).toBeDefined();
    expect(session.completedPaths.blue).toBeUndefined();
  });

  test('allows orthogonal bridge crossing while forbidding turns on bridge', () => {
    let session = createSessionState();
    session = startDrag(crossingLevel, session, { x: 0, y: 1 }).session;
    session = validateMove(crossingLevel, session, { x: 1, y: 1 }).session;
    session = validateMove(crossingLevel, session, { x: 2, y: 1 }).session;

    let next = startDrag(crossingLevel, session, { x: 1, y: 0 }).session;
    next = validateMove(crossingLevel, next, { x: 1, y: 1 }).session;
    const crossing = validateMove(crossingLevel, next, { x: 1, y: 2 });

    expect(crossing.status).toBe('complete');
    expect(crossing.session.completedPaths.red).toBeDefined();
    expect(crossing.session.completedPaths.blue).toBeDefined();

    let invalid = startDrag(crossingLevel, createSessionState(), { x: 0, y: 1 }).session;
    invalid = validateMove(crossingLevel, invalid, { x: 1, y: 1 }).session;
    const turning = validateMove(crossingLevel, invalid, { x: 1, y: 2 });

    expect(turning.status).toBe('invalid');
    expect(turning.reason).toBe('bridge-turn');
  });

  test('rejects wall entry', () => {
    let session = createSessionState();
    session = startDrag(wallLevel, session, { x: 0, y: 1 }).session;
    const result = validateMove(wallLevel, session, { x: 1, y: 1 });
    expect(result.status).toBe('ok');

    let blue = startDrag(wallLevel, createSessionState(), { x: 1, y: 2 }).session;
    const blocked = validateMove(wallLevel, blue, { x: 1, y: 1 });
    expect(blocked.status).toBe('ok');
    const wallHit = validateMove(wallLevel, blocked.session, { x: 1, y: 0 });
    expect(wallHit.status).toBe('invalid');
    expect(wallHit.reason).toBe('wall');
  });

  test('generated levels are solvable, deterministic, and strictly increasing in difficulty', () => {
    const first = generateLevels();
    const second = generateLevels();
    const analyses = first.levels.map((level) => analyzeLevel(level));

    expect(first.levels).toHaveLength(20);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    analyses.forEach((analysis) => expect(analysis.valid).toBe(true));
    first.levels.forEach((level, index) => {
      expect(level.name).toBe(`level ${index + 1}`);
      expect(level.id).toBe(`level-${index + 1}`);
      expect(level.gridSize).toBeGreaterThanOrEqual(3);
      expect(level.gridSize).toBeLessThanOrEqual(8);
      expect(level.pairs.length).toBeGreaterThanOrEqual(2);
      expect(level.pairs.length).toBeGreaterThanOrEqual(pairBandByGrid[level.gridSize].min);
      expect(level.pairs.length).toBeLessThanOrEqual(pairBandByGrid[level.gridSize].max);
      expect(analyses[index].bridgeCrossings).toBe(level.bridges.length);
      expect(analyses[index].playableAreaConnected).toBe(true);
      expect(analyses[index].hasFullWallDivider).toBe(false);
    });
    first.levels.forEach((level, index, array) => {
      if (index === 0) {
        return;
      }
      expect(level.difficultyScore).toBeGreaterThan(array[index - 1].difficultyScore);
    });
  });

  test('generated levels satisfy the new variety requirements', () => {
    const levels = generateLevels().levels;
    const analyses = levels.map((level) => analyzeLevel(level));
    const early = analyses.slice(0, 10);
    const late = analyses.slice(10);
    const earlyNecessaryTurns = early.map((analysis) => analysis.necessaryTurns);
    const lateNecessaryTurns = late.map((analysis) => analysis.necessaryTurns);
    const earlyNecessaryRatios = early.map((analysis) => analysis.necessaryTurnRatio);
    const lateNecessaryRatios = late.map((analysis) => analysis.necessaryTurnRatio);

    expect(levels.filter((level) => level.bridges.length === 0 && level.walls.length === 0)).toHaveLength(6);
    expect(levels.filter((level) => level.bridges.length === 0 && level.walls.length > 0)).toHaveLength(4);
    expect(levels.filter((level) => level.bridges.length === 1)).toHaveLength(6);
    expect(levels.filter((level) => level.bridges.length === 2)).toHaveLength(4);
    expect(levels.filter((level) => largestWallChain(level) >= 3).length).toBeGreaterThanOrEqual(4);
    expect(levels.slice(0, 8).some((level) => level.bridges.length === 0 && level.walls.length === 0)).toBe(true);
    expect(levels.slice(0, 8).some((level) => level.bridges.length === 0 && level.walls.length > 0)).toBe(true);
    expect(levels.slice(0, 8).some((level) => level.bridges.length === 1)).toBe(true);
    expect(levels.slice(9).filter((level) => level.bridges.length === 2)).toHaveLength(4);
    expect(levels.filter((level) => isOldCenteredBridgeTopology(level))).toHaveLength(0);
    analyses.forEach((analysis) => {
      expect(analysis.playableAreaConnected).toBe(true);
      expect(analysis.hasFullWallDivider).toBe(false);
    });
    expect(median(lateNecessaryTurns)).toBeGreaterThan(median(earlyNecessaryTurns));
    expect(median(lateNecessaryRatios)).toBeGreaterThanOrEqual(median(earlyNecessaryRatios));
    analyses.slice(13).forEach((analysis, index) => {
      const level = levels[index + 13];
      if (level.bridges.length > 0) {
        expect(analysis.bridgePathsWithRequiredTurns).toBeGreaterThan(0);
      }
    });
  });

  test('analyzer rejects bridges that are not fully crossed', () => {
    const invalidLevel: LevelDefinition = {
      id: 'unused-bridge',
      name: 'unused bridge',
      gridSize: 4,
      difficultyScore: 0,
      seed: 'unused-bridge',
      walls: [],
      bridges: [{ x: 1, y: 1, orientation: 'horizontal' }],
      pairs: [
        {
          id: 'red',
          color: '#ff6b6b',
          start: { x: 0, y: 1 },
          end: { x: 3, y: 1 }
        },
        {
          id: 'blue',
          color: '#4cc9f0',
          start: { x: 0, y: 0 },
          end: { x: 0, y: 3 }
        }
      ],
      solutionPaths: [
        {
          pairId: 'red',
          color: '#ff6b6b',
          cells: [
            { x: 0, y: 1 },
            { x: 1, y: 1 },
            { x: 2, y: 1 },
            { x: 3, y: 1 }
          ]
        },
        {
          pairId: 'blue',
          color: '#4cc9f0',
          cells: [
            { x: 0, y: 0 },
            { x: 0, y: 1 },
            { x: 0, y: 2 },
            { x: 0, y: 3 }
          ]
        }
      ]
    };

    const analysis = analyzeLevel(invalidLevel);
    expect(analysis.valid).toBe(false);
    expect(analysis.errors).toContain('Bridge at 1,1 must be used by exactly two paths');
  });

  test('win requires every pair connected and every open cell covered', () => {
    const level = generateLevels().levels[0];
    const session = {
      completedPaths: Object.fromEntries(
        (level.solutionPaths ?? []).map((path) => [path.pairId, path.cells])
      ),
      dragPath: null,
      dragColor: null,
      lastResolvedConflicts: []
    };

    const result = checkWin(level, session);
    expect(result.won).toBe(true);
    expect(result.uncoveredCount).toBe(0);
  });
});

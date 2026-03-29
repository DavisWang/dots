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

const levelGeometrySignature = (level: LevelDefinition): string =>
  JSON.stringify({
    bridges: level.bridges,
    gridSize: level.gridSize,
    paths: level.solutionPaths?.map((path) => path.cells),
    walls: level.walls
  });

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

  test('generated levels are solvable, deterministic, and match the 100-level campaign structure', () => {
    const first = generateLevels();
    const second = generateLevels();
    const analyses = first.levels.map((level) => analyzeLevel(level));
    const climb = first.levels.slice(10, 50);
    const plateau = first.levels.slice(50);
    const plateauPeak = first.levels[49].difficultyScore;
    const plateauFloor = Math.ceil(plateauPeak * 0.9);
    const tutorialLabels = first.levels
      .map((level, index) => (level.tutorialLabel ? index + 1 : null))
      .filter((value): value is number => value !== null);
    const legacyLevels = first.levels.filter((level) => level.campaignSource === 'legacy');
    const regeneratedMain = [...first.levels.slice(10, 35), ...first.levels.slice(35, 49)];

    expect(first.levels).toHaveLength(100);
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
    expect(tutorialLabels).toEqual([1, 5, 8]);
    first.levels.slice(0, 10).forEach((level) => expect(level.campaignSection).toBe('tutorial'));
    first.levels.slice(0, 10).forEach((level) => expect(level.difficultyScore).toBeLessThan(first.levels[10].difficultyScore));
    climb.forEach((level, index, array) => {
      if (index === 0) {
        return;
      }
      expect(level.difficultyScore).toBeGreaterThan(array[index - 1].difficultyScore);
    });
    expect(first.levels[49].difficultyScore).toBe(Math.max(...first.levels.map((level) => level.difficultyScore)));
    plateau.forEach((level) => {
      expect(level.campaignSection).toBe('plateau');
      expect(level.difficultyScore).toBeLessThanOrEqual(plateauPeak);
      expect(level.difficultyScore).toBeGreaterThanOrEqual(plateauFloor);
    });
    regeneratedMain.forEach((level) => expect(level.campaignSource).toBe('generated'));
    expect(legacyLevels.length).toBeGreaterThan(0);
    expect(legacyLevels.length).toBeLessThan(20);
    expect(new Set(legacyLevels.map(levelGeometrySignature)).size).toBe(legacyLevels.length);
  });

  test('generated levels satisfy the campaign pacing requirements', () => {
    const levels = generateLevels().levels;
    const analyses = levels.map((level) => analyzeLevel(level));
    const tutorial = levels.slice(0, 10);
    const earlyClimb = levels.slice(10, 35);
    const lateClimb = levels.slice(35, 50);
    const plateau = levels.slice(50);
    const regeneratedMain = [...levels.slice(10, 35), ...levels.slice(35, 49)];
    const preBridgeLow = levels.slice(10, 18);
    const preBridgeMid = levels.slice(18, 27);
    const preBridgeHigh = levels.slice(27, 35);

    expect(tutorial.filter((level) => level.bridges.length === 2)).toHaveLength(0);
    expect(levels.slice(0, 35).filter((level) => level.bridges.length === 2)).toHaveLength(0);
    expect(preBridgeLow.every((level) => level.gridSize === 5)).toBe(true);
    expect(preBridgeMid.every((level) => level.gridSize === 6)).toBe(true);
    expect(preBridgeHigh.every((level) => level.gridSize === 7)).toBe(true);
    expect(earlyClimb.some((level) => level.walls.length > 0 && level.bridges.length === 0)).toBe(true);
    expect(earlyClimb.some((level) => level.bridges.length === 1)).toBe(true);
    expect(lateClimb.some((level) => level.bridges.length === 2)).toBe(true);
    regeneratedMain.forEach((level) => expect(level.campaignSource).toBe('generated'));
    expect(levels.filter((level) => largestWallChain(level) >= 3).length).toBeGreaterThanOrEqual(10);
    expect(levels.filter((level) => level.campaignSource === 'generated').length).toBeGreaterThan(70);
    expect(levels.filter((level) => level.campaignSource === 'legacy').length).toBeLessThan(20);
    expect(levels.filter((level) => level.campaignSource === 'tutorial')).toHaveLength(10);
    expect(levels.filter((level) => isOldCenteredBridgeTopology(level))).toHaveLength(0);
    analyses.forEach((analysis) => {
      expect(analysis.playableAreaConnected).toBe(true);
      expect(analysis.hasFullWallDivider).toBe(false);
    });
    levels.slice(35).forEach((level, index) => {
      const analysis = analyses[index + 35];
      if (level.bridges.length > 0) {
        expect(analysis.bridgePathsWithRequiredTurns).toBeGreaterThan(0);
      }
    });
    expect(new Set(plateau.map((level) => `${level.campaignSource}:${level.gridSize}:${level.pairs.length}:${level.bridges.length}:${level.walls.length}`)).size).toBeGreaterThan(
      new Set(lateClimb.map((level) => `${level.campaignSource}:${level.gridSize}:${level.pairs.length}:${level.bridges.length}:${level.walls.length}`)).size
    );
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

import { describe, expect, test } from 'vitest';
import { generateLevels } from '../game/levels';
import { analyzeLevel } from '../game/solver';
import { checkWin, createSessionState, endDrag, startDrag, validateMove } from '../game/session';
import type { LevelDefinition } from '../game/types';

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

  test('generated levels are solvable and strictly increasing in difficulty', () => {
    const first = generateLevels();
    const second = generateLevels();
    const analyses = first.levels.map((level) => analyzeLevel(level));

    expect(first.levels).toHaveLength(100);
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    analyses.forEach((analysis) => expect(analysis.valid).toBe(true));
    first.levels.forEach((level, index) => {
      expect(level.name).toBe(`level ${index + 1}`);
      expect(level.id).toBe(`level-${index + 1}`);
      expect(level.gridSize).toBeGreaterThanOrEqual(3);
      expect(level.gridSize).toBeLessThanOrEqual(8);
      expect(level.pairs.length).toBeGreaterThanOrEqual(2);
      expect(Math.abs(level.gridSize - level.pairs.length)).toBeLessThanOrEqual(1);
      expect(analyses[index].bridgeCrossings).toBe(level.bridges.length);
    });
    first.levels.forEach((level, index, array) => {
      if (index === 0) {
        return;
      }
      expect(level.difficultyScore).toBeGreaterThan(array[index - 1].difficultyScore);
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

import type {
  Axis,
  BridgeDefinition,
  LevelDefinition,
  PairDefinition,
  Point
} from './types';

export const pointKey = ({ x, y }: Point): string => `${x},${y}`;

export const pointsEqual = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

export const clonePoint = (point: Point): Point => ({ ...point });

export const areAdjacent = (a: Point, b: Point): boolean =>
  Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

export const axisBetween = (a: Point, b: Point): Axis => (a.x === b.x ? 'vertical' : 'horizontal');

export const isInBounds = (point: Point, gridSize: number): boolean =>
  point.x >= 0 && point.y >= 0 && point.x < gridSize && point.y < gridSize;

export const getPairAt = (level: LevelDefinition, point: Point): PairDefinition | undefined =>
  level.pairs.find((pair) => pointsEqual(pair.start, point) || pointsEqual(pair.end, point));

export const getPairById = (level: LevelDefinition, pairId: string): PairDefinition | undefined =>
  level.pairs.find((pair) => pair.id === pairId);

export const getWallAt = (level: LevelDefinition, point: Point): boolean =>
  level.walls.some((wall) => pointsEqual(wall, point));

export const getBridgeAt = (level: LevelDefinition, point: Point): BridgeDefinition | undefined =>
  level.bridges.find((bridge) => pointsEqual(bridge, point));

export const isEndpointForPair = (pair: PairDefinition, point: Point): boolean =>
  pointsEqual(pair.start, point) || pointsEqual(pair.end, point);

export const uniquePoints = (points: Point[]): Point[] => {
  const seen = new Set<string>();
  return points.filter((point) => {
    const key = pointKey(point);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

export const splitEvenly = (length: number, segments: number): number[] => {
  const base = Math.floor(length / segments);
  const remainder = length % segments;
  return Array.from({ length: segments }, (_, index) => base + (index < remainder ? 1 : 0));
};

export const buildSnakePath = (gridSize: number, wallAtEnd: Point): Point[] => {
  const cells: Point[] = [];
  for (let y = 0; y < gridSize; y += 1) {
    if (y % 2 === 0) {
      for (let x = 0; x < gridSize; x += 1) {
        cells.push({ x, y });
      }
    } else {
      for (let x = gridSize - 1; x >= 0; x -= 1) {
        cells.push({ x, y });
      }
    }
  }

  return cells.filter((cell) => !pointsEqual(cell, wallAtEnd));
};

export const gridEndWall = (gridSize: number): Point =>
  gridSize % 2 === 0 ? { x: 0, y: gridSize - 1 } : { x: gridSize - 1, y: gridSize - 1 };

export const bridgeAxisForPath = (cells: Point[], index: number): Axis | null => {
  if (index <= 0 || index >= cells.length - 1) {
    return null;
  }

  const previous = cells[index - 1];
  const current = cells[index];
  const next = cells[index + 1];
  const entryAxis = axisBetween(previous, current);
  const exitAxis = axisBetween(current, next);

  return entryAxis === exitAxis ? entryAxis : null;
};

export const pathTurnCount = (cells: Point[]): number => {
  let turns = 0;
  for (let index = 1; index < cells.length - 1; index += 1) {
    if (axisBetween(cells[index - 1], cells[index]) !== axisBetween(cells[index], cells[index + 1])) {
      turns += 1;
    }
  }
  return turns;
};

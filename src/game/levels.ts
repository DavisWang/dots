import type {
  Axis,
  GeneratedLevelSet,
  LevelDefinition,
  LevelSolutionPath,
  PairDefinition,
  Point
} from './types';
import { analyzeLevel, pathFromCells } from './solver';
import { clonePoint, splitEvenly } from './utils';

const TARGET_LEVEL_COUNT = 100;
const GENERATOR_SEED = 'dots-v3';
const MIN_GRID_SIZE = 3;
const MAX_GRID_SIZE = 8;
const MAX_WALLS_PER_LEVEL = 2;
const PALETTE = ['#ff6b6b', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#90be6d', '#c77dff', '#ff9f1c', '#72efdd'];

type TraversalMode = 'row-forward' | 'row-reverse' | 'column-forward' | 'column-reverse';

interface RegionBounds {
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
}

interface RegionSpec {
  key: string;
  bounds: RegionBounds;
}

interface RegionCandidate {
  cells: Point[];
  key: string;
}

interface RegionTrim {
  start: number;
  end: number;
}

interface BlueprintCandidate {
  bridge: Point;
  gridSize: number;
  orientation: Axis;
  layoutSeed: number;
  pairTarget: number;
  wallBudget: number;
}

interface BuiltBlueprint {
  bridge: Point;
  gridSize: number;
  orientation: Axis;
  paths: LevelSolutionPath[];
  walls: Point[];
}

interface LevelCandidate {
  blueprint: BuiltBlueprint;
  rawDifficulty: number;
  signature: string;
}

/**
 * The shipped content pipeline stays solution-first. Each candidate starts from a
 * fully solved board: two bridge-crossing trunk paths plus four independently
 * tiled regions. Endpoints, walls, and difficulty are all derived from that
 * solved state and then revalidated through the analyzer.
 */
const buildLevelSet = (): GeneratedLevelSet => {
  const candidates = buildValidatedCandidates();
  if (candidates.length < TARGET_LEVEL_COUNT) {
    throw new Error(`Expected at least ${TARGET_LEVEL_COUNT} level candidates, found ${candidates.length}`);
  }

  const sampled = sampleDifficultyCurve(candidates, TARGET_LEVEL_COUNT);
  let previousDifficulty = Number.NEGATIVE_INFINITY;
  const levels = sampled.map((candidate, index) => {
    const level = toLevelDefinition(index + 1, candidate, previousDifficulty);
    previousDifficulty = level.difficultyScore;
    return level;
  });

  return {
    levels,
    seed: GENERATOR_SEED
  };
};

const buildValidatedCandidates = (): LevelCandidate[] => {
  const deduped = new Map<string, LevelCandidate>();

  enumerateBlueprintCandidates().forEach((candidate) => {
    const built = buildBlueprint(candidate);
    if (!built) {
      return;
    }

    const tempLevel = levelFromBuiltBlueprint(`candidate-${deduped.size + 1}`, built, 0, `${GENERATOR_SEED}-candidate`);
    const analysis = analyzeLevel(tempLevel);
    if (!analysis.valid) {
      return;
    }

    const signature = levelSignature(tempLevel);
    if (deduped.has(signature)) {
      return;
    }

    deduped.set(signature, {
      blueprint: built,
      rawDifficulty: analysis.difficultyScore,
      signature
    });
  });

  return [...deduped.values()].sort(
    (left, right) => left.rawDifficulty - right.rawDifficulty || left.signature.localeCompare(right.signature)
  );
};

const enumerateBlueprintCandidates = (): BlueprintCandidate[] => {
  const candidates: BlueprintCandidate[] = [];

  for (let gridSize = MIN_GRID_SIZE; gridSize <= MAX_GRID_SIZE; gridSize += 1) {
    const pairTargets = allowedPairTargets(gridSize);

    for (let y = 1; y < gridSize - 1; y += 1) {
      for (let x = 1; x < gridSize - 1; x += 1) {
        for (const orientation of ['horizontal', 'vertical'] as const) {
          for (const pairTarget of pairTargets) {
            for (let layoutSeed = 0; layoutSeed < 2; layoutSeed += 1) {
              for (let wallBudget = 0; wallBudget <= MAX_WALLS_PER_LEVEL; wallBudget += 1) {
                candidates.push({
                  bridge: { x, y },
                  gridSize,
                  orientation,
                  layoutSeed,
                  pairTarget,
                  wallBudget
                });
              }
            }
          }
        }
      }
    }
  }

  return candidates;
};

const allowedPairTargets = (gridSize: number): number[] => {
  const minimum = Math.max(2, gridSize - 1);
  const maximum = gridSize + 1;
  return Array.from({ length: maximum - minimum + 1 }, (_, index) => minimum + index);
};

const buildBlueprint = (candidate: BlueprintCandidate): BuiltBlueprint | null => {
  const bridge = clonePoint(candidate.bridge);
  const trunkPaths = [
    pathFromCells(
      'trunk-horizontal',
      PALETTE[0],
      Array.from({ length: candidate.gridSize }, (_, x) => ({ x, y: bridge.y }))
    ),
    pathFromCells(
      'trunk-vertical',
      PALETTE[1],
      Array.from({ length: candidate.gridSize }, (_, y) => ({ x: bridge.x, y }))
    )
  ];

  const regionSpecs = buildRegionSpecs(candidate.gridSize, bridge);
  const regions = regionSpecs.map((spec, index) => ({
    key: spec.key,
    cells: traverseBounds(spec.bounds, traversalModeForRegion(candidate, index))
  }));
  const trims = assignRegionTrims(regions, candidate.wallBudget, candidate.layoutSeed);
  const trimmedRegions = regions.map((region, index) => trimRegion(region, trims[index]));

  const totalRegionSegments = candidate.pairTarget - trunkPaths.length;
  const segmentCounts = allocateSegments(trimmedRegions.map((region) => region.cells.length), totalRegionSegments, candidate.layoutSeed);
  if (!segmentCounts) {
    return null;
  }

  const regionPaths: LevelSolutionPath[] = [];
  let colorIndex = trunkPaths.length;
  trimmedRegions.forEach((region, index) => {
    splitIntoSegments(region.cells, segmentCounts[index]).forEach((cells, segmentIndex) => {
      regionPaths.push(pathFromCells(`${region.key}-${segmentIndex + 1}`, PALETTE[colorIndex % PALETTE.length], cells));
      colorIndex += 1;
    });
  });

  return {
    bridge,
    gridSize: candidate.gridSize,
    orientation: candidate.orientation,
    paths: [...trunkPaths, ...regionPaths],
    walls: trimmedRegions.flatMap((region) => region.walls)
  };
};

const buildRegionSpecs = (gridSize: number, bridge: Point): RegionSpec[] => [
  {
    key: 'top-left',
    bounds: { xStart: 0, xEnd: bridge.x - 1, yStart: 0, yEnd: bridge.y - 1 }
  },
  {
    key: 'top-right',
    bounds: { xStart: bridge.x + 1, xEnd: gridSize - 1, yStart: 0, yEnd: bridge.y - 1 }
  },
  {
    key: 'bottom-left',
    bounds: { xStart: 0, xEnd: bridge.x - 1, yStart: bridge.y + 1, yEnd: gridSize - 1 }
  },
  {
    key: 'bottom-right',
    bounds: { xStart: bridge.x + 1, xEnd: gridSize - 1, yStart: bridge.y + 1, yEnd: gridSize - 1 }
  }
];

const traversalModeForRegion = (candidate: BlueprintCandidate, regionIndex: number): TraversalMode => {
  const index = (candidate.bridge.x + candidate.bridge.y + candidate.layoutSeed + regionIndex) % 4;
  return ['row-forward', 'row-reverse', 'column-forward', 'column-reverse'][index] as TraversalMode;
};

const traverseBounds = (bounds: RegionBounds, mode: TraversalMode): Point[] => {
  if (bounds.xStart > bounds.xEnd || bounds.yStart > bounds.yEnd) {
    return [];
  }

  const cells: Point[] = [];

  if (mode === 'row-forward' || mode === 'row-reverse') {
    for (let y = bounds.yStart; y <= bounds.yEnd; y += 1) {
      const forward = (y - bounds.yStart) % 2 === 0;
      if (forward) {
        for (let x = bounds.xStart; x <= bounds.xEnd; x += 1) {
          cells.push({ x, y });
        }
      } else {
        for (let x = bounds.xEnd; x >= bounds.xStart; x -= 1) {
          cells.push({ x, y });
        }
      }
    }
  } else {
    for (let x = bounds.xStart; x <= bounds.xEnd; x += 1) {
      const downward = (x - bounds.xStart) % 2 === 0;
      if (downward) {
        for (let y = bounds.yStart; y <= bounds.yEnd; y += 1) {
          cells.push({ x, y });
        }
      } else {
        for (let y = bounds.yEnd; y >= bounds.yStart; y -= 1) {
          cells.push({ x, y });
        }
      }
    }
  }

  return mode === 'row-reverse' || mode === 'column-reverse' ? cells.reverse() : cells;
};

const assignRegionTrims = (regions: RegionCandidate[], wallBudget: number, layoutSeed: number): RegionTrim[] => {
  const trims = regions.map<RegionTrim>(() => ({ start: 0, end: 0 }));
  if (wallBudget === 0) {
    return trims;
  }

  const order = regions
    .map((region, index) => ({ index, length: region.cells.length }))
    .sort((left, right) => right.length - left.length || ((left.index + layoutSeed) % regions.length) - ((right.index + layoutSeed) % regions.length))
    .map((item) => item.index);

  for (let trimIndex = 0; trimIndex < wallBudget; trimIndex += 1) {
    const regionIndex = order[trimIndex % order.length];
    const region = regions[regionIndex];
    const targetTrim = trims[regionIndex];
    if (region.cells.length - targetTrim.start - targetTrim.end < 4) {
      continue;
    }

    if ((trimIndex + layoutSeed) % 2 === 0) {
      targetTrim.start += 1;
    } else {
      targetTrim.end += 1;
    }
  }

  return trims;
};

const trimRegion = (region: RegionCandidate, trim: RegionTrim): RegionCandidate & { walls: Point[] } => {
  const start = trim.start;
  const end = region.cells.length - trim.end;
  const usableCells = region.cells.slice(start, end).map(clonePoint);
  const walls = [...region.cells.slice(0, start), ...region.cells.slice(end)].map(clonePoint);

  return {
    ...region,
    cells: usableCells,
    walls
  };
};

const allocateSegments = (regionLengths: number[], totalSegments: number, seed: number): number[] | null => {
  if (totalSegments === 0) {
    return regionLengths.map(() => 0);
  }

  const capacities = regionLengths.map((length) => Math.floor(length / 2));
  const totalCapacity = capacities.reduce((sum, value) => sum + value, 0);
  if (totalCapacity < totalSegments) {
    return null;
  }

  const segments = regionLengths.map(() => 0);
  const regionCount = regionLengths.length;
  const tieBreaker = Array.from({ length: regionCount }, (_, index) => (index + seed) % regionCount);

  for (let segmentIndex = 0; segmentIndex < totalSegments; segmentIndex += 1) {
    let selectedRegion = -1;
    let bestScore = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < regionLengths.length; index += 1) {
      if (segments[index] >= capacities[index]) {
        continue;
      }

      const score = regionLengths[index] / (segments[index] + 1) + tieBreaker[index] * 0.01;
      if (score > bestScore) {
        bestScore = score;
        selectedRegion = index;
      }
    }

    if (selectedRegion === -1) {
      return null;
    }

    segments[selectedRegion] += 1;
  }

  return segments;
};

const splitIntoSegments = (cells: Point[], segmentCount: number): Point[][] => {
  if (segmentCount === 0) {
    return [];
  }

  const lengths = splitEvenly(cells.length, segmentCount);
  if (lengths.some((length) => length < 2)) {
    throw new Error(`Invalid segment split: ${cells.length} cells into ${segmentCount} segments`);
  }

  const segments: Point[][] = [];
  let cursor = 0;
  lengths.forEach((length) => {
    segments.push(cells.slice(cursor, cursor + length).map(clonePoint));
    cursor += length;
  });

  return segments;
};

const sampleDifficultyCurve = (candidates: LevelCandidate[], count: number): LevelCandidate[] => {
  const selected: LevelCandidate[] = [];
  const seen = new Set<string>();

  for (let index = 0; index < count; index += 1) {
    const target = Math.floor((index * (candidates.length - 1)) / Math.max(count - 1, 1));
    let cursor = target;
    while (cursor < candidates.length && seen.has(candidates[cursor].signature)) {
      cursor += 1;
    }

    if (cursor >= candidates.length) {
      cursor = target;
      while (cursor >= 0 && seen.has(candidates[cursor].signature)) {
        cursor -= 1;
      }
    }

    if (cursor < 0 || cursor >= candidates.length) {
      throw new Error('Unable to sample enough unique levels');
    }

    selected.push(candidates[cursor]);
    seen.add(candidates[cursor].signature);
  }

  return selected.sort((left, right) => left.rawDifficulty - right.rawDifficulty || left.signature.localeCompare(right.signature));
};

const toLevelDefinition = (levelNumber: number, candidate: LevelCandidate, previousDifficulty: number): LevelDefinition => {
  const levelId = `level-${levelNumber}`;
  const seed = `${GENERATOR_SEED}-${levelNumber}`;
  const minimumDifficulty = Number.isFinite(previousDifficulty) ? previousDifficulty + 1 : candidate.rawDifficulty;
  const difficultyScore = Math.max(candidate.rawDifficulty, minimumDifficulty);

  return levelFromBuiltBlueprint(levelId, candidate.blueprint, difficultyScore, seed, levelNumber);
};

const levelFromBuiltBlueprint = (
  levelId: string,
  blueprint: BuiltBlueprint,
  difficultyScore: number,
  seed: string,
  levelNumber = 0
): LevelDefinition => {
  const pairs: PairDefinition[] = blueprint.paths.map((path, index) => ({
    id: levelNumber > 0 ? `pair-${levelNumber}-${index + 1}` : `${levelId}-${index + 1}`,
    color: path.color,
    start: clonePoint(path.cells[0]),
    end: clonePoint(path.cells[path.cells.length - 1])
  }));

  const solutionPaths = blueprint.paths.map((path, index) => pathFromCells(pairs[index].id, path.color, path.cells));

  return {
    id: levelId,
    name: levelNumber > 0 ? `level ${levelNumber}` : levelId,
    gridSize: blueprint.gridSize,
    pairs,
    walls: blueprint.walls.map(clonePoint),
    bridges: [{ ...blueprint.bridge, orientation: blueprint.orientation }],
    difficultyScore,
    seed,
    solutionPaths
  };
};

const levelSignature = (level: LevelDefinition): string =>
  JSON.stringify({
    gridSize: level.gridSize,
    bridges: level.bridges,
    walls: level.walls,
    solutionPaths: level.solutionPaths?.map((path) => path.cells)
  });

const GENERATED_LEVELS = buildLevelSet();

/**
 * Returns the shipped deterministic level set. The public API stays intentionally
 * small so the app, tests, and persistence layer all read the same frozen content.
 */
export const generateLevels = (): GeneratedLevelSet => GENERATED_LEVELS;

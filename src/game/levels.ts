import type {
  Axis,
  BridgeDefinition,
  GeneratedLevelSet,
  LevelAnalysis,
  LevelDefinition,
  LevelSolutionPath,
  PairDefinition,
  Point
} from './types';
import { analyzeLevel, hasFullWallDivider, isPlayableAreaConnected, pathFromCells } from './solver';
import { areAdjacent, clonePoint, pointKey, pointsEqual, splitEvenly } from './utils';

const TARGET_LEVEL_COUNT = 20;
const GENERATOR_SEED = 'dots-v5';
const MIN_GRID_SIZE = 3;
const MAX_GRID_SIZE = 8;
const PALETTE = ['#ff6b6b', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585', '#90be6d', '#c77dff', '#ff9f1c', '#72efdd'];
const MAX_HAMILTONIAN_COMPONENT_SIZE = 28;
const MAX_HAMILTONIAN_SEARCH_STEPS = 40000;
const MAX_WALL_GUIDE_VARIANTS = 10;
const MAX_BRIDGE_WALL_OPTIONS = 3;

type BlueprintFamily = 'clean' | 'wall-led' | 'single-bridge' | 'multi-bridge';
type TraversalMode =
  | 'row-forward'
  | 'row-reverse'
  | 'column-forward'
  | 'column-reverse'
  | 'spiral-forward'
  | 'spiral-reverse';

interface PairBand {
  max: number;
  min: number;
}

interface Bounds {
  xStart: number;
  xEnd: number;
  yStart: number;
  yEnd: number;
}

interface WallTopology {
  id: string;
  walls: Point[];
}

interface PathPlan {
  end: Point;
  start: Point;
  via: Point[];
}

interface BuiltBlueprint {
  family: BlueprintFamily;
  bridges: BridgeDefinition[];
  gridSize: number;
  paths: LevelSolutionPath[];
  topologySignature: string;
  walls: Point[];
}

interface LevelCandidate {
  analysis: LevelAnalysis;
  blueprint: BuiltBlueprint;
  signature: string;
}

interface LevelSlot {
  family: BlueprintFamily;
  gridSize: number;
  pairTarget: number;
}

const PAIR_COUNT_BANDS: Record<number, PairBand> = {
  3: { min: 2, max: 3 },
  4: { min: 2, max: 5 },
  5: { min: 3, max: 6 },
  6: { min: 4, max: 8 },
  7: { min: 5, max: 9 },
  8: { min: 6, max: 10 }
};

const LEVEL_SLOTS: LevelSlot[] = [
  { family: 'clean', gridSize: 3, pairTarget: 2 },
  { family: 'wall-led', gridSize: 4, pairTarget: 3 },
  { family: 'single-bridge', gridSize: 4, pairTarget: 3 },
  { family: 'clean', gridSize: 4, pairTarget: 5 },
  { family: 'wall-led', gridSize: 5, pairTarget: 4 },
  { family: 'single-bridge', gridSize: 5, pairTarget: 5 },
  { family: 'clean', gridSize: 5, pairTarget: 6 },
  { family: 'clean', gridSize: 5, pairTarget: 4 },
  { family: 'single-bridge', gridSize: 6, pairTarget: 5 },
  { family: 'multi-bridge', gridSize: 6, pairTarget: 7 },
  { family: 'wall-led', gridSize: 6, pairTarget: 7 },
  { family: 'single-bridge', gridSize: 6, pairTarget: 8 },
  { family: 'clean', gridSize: 7, pairTarget: 5 },
  { family: 'wall-led', gridSize: 7, pairTarget: 7 },
  { family: 'single-bridge', gridSize: 7, pairTarget: 8 },
  { family: 'multi-bridge', gridSize: 7, pairTarget: 9 },
  { family: 'clean', gridSize: 8, pairTarget: 6 },
  { family: 'single-bridge', gridSize: 8, pairTarget: 8 },
  { family: 'multi-bridge', gridSize: 8, pairTarget: 9 },
  { family: 'multi-bridge', gridSize: 8, pairTarget: 10 }
];

const WALL_SHAPES: Array<{ id: string; cells: Point[] }> = [
  {
    id: 'elbow-short',
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 2 }
    ]
  },
  {
    id: 'elbow-long',
    cells: [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 }
    ]
  },
  {
    id: 'zigzag',
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 }
    ]
  },
  {
    id: 'staircase',
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 }
    ]
  },
  {
    id: 'offset-spine',
    cells: [
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 0, y: 3 },
      { x: 1, y: 3 },
      { x: 2, y: 3 }
    ]
  },
  {
    id: 'open-pocket',
    cells: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 }
    ]
  }
];

const slotKey = ({ family, gridSize, pairTarget }: LevelSlot): string => `${family}:${gridSize}:${pairTarget}`;

const pairBandForGridSize = (gridSize: number): PairBand => {
  const band = PAIR_COUNT_BANDS[gridSize];
  if (!band) {
    throw new Error(`Missing pair band for grid size ${gridSize}`);
  }
  return band;
};

const validateSlotConfiguration = () => {
  if (LEVEL_SLOTS.length !== TARGET_LEVEL_COUNT) {
    throw new Error(`Expected ${TARGET_LEVEL_COUNT} shipped slots, received ${LEVEL_SLOTS.length}`);
  }

  LEVEL_SLOTS.forEach((slot) => {
    const band = pairBandForGridSize(slot.gridSize);
    if (slot.gridSize < MIN_GRID_SIZE || slot.gridSize > MAX_GRID_SIZE) {
      throw new Error(`Unsupported grid size ${slot.gridSize}`);
    }
    if (slot.pairTarget < band.min || slot.pairTarget > band.max) {
      throw new Error(`Slot ${slot.family} ${slot.gridSize}/${slot.pairTarget} is outside the configured pair band`);
    }
  });
};

validateSlotConfiguration();

/**
 * The shipped content stays deterministic and solution-first. This revision
 * broadens the candidate search space with connected wall topologies, wider
 * pair-density bands, and bridge routes that can bend around real constraints.
 */
const buildLevelSet = (): GeneratedLevelSet => ({
  levels: selectShippedLevels(buildCandidateGroups()),
  seed: GENERATOR_SEED
});

const buildCandidateGroups = (): Map<string, LevelCandidate[]> =>
  new Map(LEVEL_SLOTS.map((slot) => [slotKey(slot), buildCandidatesForSlot(slot)]));

const buildCandidatesForSlot = (slot: LevelSlot): LevelCandidate[] => {
  const builders: Array<() => BuiltBlueprint[]> = [
    () => buildCleanBlueprints(slot),
    () => buildWallLedBlueprints(slot),
    () => buildSingleBridgeBlueprints(slot),
    () => buildMultiBridgeBlueprints(slot)
  ];
  const deduped = new Map<string, LevelCandidate>();

  builders.forEach((build) => {
    build().forEach((blueprint) => {
      if (blueprint.family !== slot.family) {
        return;
      }

      const tempLevel = levelFromBuiltBlueprint(
        `candidate-${slot.family}-${slot.gridSize}-${slot.pairTarget}-${deduped.size + 1}`,
        blueprint,
        0,
        `${GENERATOR_SEED}-candidate`
      );
      const analysis = analyzeLevel(tempLevel);
      if (!analysis.valid) {
        return;
      }

      const signature = levelSignature(tempLevel);
      if (deduped.has(signature)) {
        return;
      }

      deduped.set(signature, {
        analysis,
        blueprint,
        signature
      });
    });
  });

  const candidates = [...deduped.values()].sort(
    (left, right) =>
      right.analysis.difficultyScore - left.analysis.difficultyScore ||
      right.analysis.necessaryTurns - left.analysis.necessaryTurns ||
      right.analysis.maxPathLength - left.analysis.maxPathLength ||
      left.blueprint.topologySignature.localeCompare(right.blueprint.topologySignature) ||
      left.signature.localeCompare(right.signature)
  );

  if (candidates.length === 0) {
    throw new Error(`No valid candidates for ${slot.family} ${slot.gridSize}x${slot.gridSize} / ${slot.pairTarget} pairs`);
  }

  return candidates;
};

const bridgeTurnRequirementMet = (candidate: LevelCandidate, levelNumber: number, family: BlueprintFamily): boolean => {
  if ((family === 'single-bridge' || family === 'multi-bridge') && levelNumber >= 14) {
    return candidate.analysis.bridgePathsWithRequiredTurns >= 1;
  }
  return true;
};

const selectShippedLevels = (groups: Map<string, LevelCandidate[]>): LevelDefinition[] => {
  const levels: LevelDefinition[] = [];
  const usedExactSignatures = new Set<string>();
  const usedTopologySignatures = new Set<string>();
  let previousDifficulty = Number.NEGATIVE_INFINITY;

  LEVEL_SLOTS.forEach((slot, index) => {
    const levelNumber = index + 1;
    const candidates = groups.get(slotKey(slot)) ?? [];
    const candidate = candidates.find((item) => {
      if (usedExactSignatures.has(item.signature) || usedTopologySignatures.has(item.blueprint.topologySignature)) {
        return false;
      }

      if (isOldCenteredBridgeTopology(item.blueprint)) {
        return false;
      }

      if (!bridgeTurnRequirementMet(item, levelNumber, slot.family)) {
        return false;
      }

      return true;
    });

    if (!candidate) {
      throw new Error(`Unable to select level ${levelNumber} for ${slot.family}`);
    }

    const level = toLevelDefinition(levelNumber, candidate, previousDifficulty);
    previousDifficulty = level.difficultyScore;
    usedExactSignatures.add(candidate.signature);
    usedTopologySignatures.add(candidate.blueprint.topologySignature);
    levels.push(level);
  });

  return levels;
};

const buildCleanBlueprints = (slot: LevelSlot): BuiltBlueprint[] => {
  if (slot.family !== 'clean') {
    return [];
  }

  const bounds = { xStart: 0, xEnd: slot.gridSize - 1, yStart: 0, yEnd: slot.gridSize - 1 };
  const traversals = [
    buildTraversalFromBounds(bounds, 'row-forward'),
    buildTraversalFromBounds(bounds, 'row-reverse'),
    buildTraversalFromBounds(bounds, 'column-forward'),
    buildTraversalFromBounds(bounds, 'column-reverse'),
    buildTraversalFromBounds(bounds, 'spiral-forward'),
    buildTraversalFromBounds(bounds, 'spiral-reverse')
  ];

  return traversals.flatMap((cells, seed) => {
    const built = buildBlueprintFromFixedAndRegions({
      family: 'clean',
      gridSize: slot.gridSize,
      pairTarget: slot.pairTarget,
      fixedPaths: [],
      regionTraversals: [cells],
      walls: [],
      bridges: [],
      seed
    });
    return built ? [built] : [];
  });
};

const buildWallLedBlueprints = (slot: LevelSlot): BuiltBlueprint[] => {
  if (slot.family !== 'wall-led') {
    return [];
  }

  const blueprints: BuiltBlueprint[] = [];
  enumerateWallTopologies(slot.gridSize).forEach((topology, topologyIndex) => {
    const variants = [[], ...buildWallGuideVariants(slot.gridSize, topology.walls, slot.pairTarget, topologyIndex)];
    variants.forEach((fixedPaths, variantIndex) => {
      const built = buildBlueprintFromRemainingComponents({
        family: 'wall-led',
        gridSize: slot.gridSize,
        pairTarget: slot.pairTarget,
        fixedPaths,
        walls: topology.walls,
        bridges: [],
        seed: topologyIndex * 37 + variantIndex
      });
      if (built) {
        blueprints.push(built);
      }
    });
  });

  return blueprints;
};

const buildSingleBridgeBlueprints = (slot: LevelSlot): BuiltBlueprint[] => {
  if (slot.family !== 'single-bridge') {
    return [];
  }

  const blueprints: BuiltBlueprint[] = [];
  enumerateSingleBridgeSpecs(slot.gridSize).forEach((spec, specIndex) => {
    const wallOptions = compatibleWallOptions(slot.gridSize, [
      spec.bridge,
      { x: spec.bridge.x - 1, y: spec.bridge.y },
      { x: spec.bridge.x + 1, y: spec.bridge.y },
      { x: spec.bridge.x, y: spec.bridge.y - 1 },
      { x: spec.bridge.x, y: spec.bridge.y + 1 }
    ]);

    wallOptions.forEach((walls, wallsIndex) => {
      const fixedPaths = buildSingleBridgeFixedPaths(slot.gridSize, spec.bridge, walls, spec.seed + wallsIndex);
      if (!fixedPaths) {
        return;
      }

      const built = buildBlueprintFromRemainingComponents({
        family: 'single-bridge',
        gridSize: slot.gridSize,
        pairTarget: slot.pairTarget,
        fixedPaths,
        walls,
        bridges: [{ ...spec.bridge, orientation: spec.orientation }],
        seed: specIndex * 61 + wallsIndex
      });
      if (built && !isOldCenteredBridgeTopology(built)) {
        blueprints.push(built);
      }
    });
  });

  enumerateLegacySingleBridgeSpecs(slot.gridSize).forEach((spec, specIndex) => {
    const built = buildBlueprintFromRemainingComponents({
      family: 'single-bridge',
      gridSize: slot.gridSize,
      pairTarget: slot.pairTarget,
      fixedPaths: [
        pathFromCells('bridge-horizontal', PALETTE[0], spec.horizontalPath),
        pathFromCells('bridge-vertical', PALETTE[1], spec.verticalPath)
      ],
      walls: [],
      bridges: [{ ...spec.bridge, orientation: spec.orientation }],
      seed: 3000 + specIndex
    });

    if (built && !isOldCenteredBridgeTopology(built)) {
      blueprints.push(built);
    }
  });

  return blueprints;
};

const buildMultiBridgeBlueprints = (slot: LevelSlot): BuiltBlueprint[] => {
  if (slot.family !== 'multi-bridge') {
    return [];
  }

  const blueprints: BuiltBlueprint[] = [];
  enumerateMultiBridgeSpecs(slot.gridSize).forEach((spec, specIndex) => {
    const reserved = spec.bridges.flatMap((bridge) => [
      bridge,
      { x: bridge.x - 1, y: bridge.y },
      { x: bridge.x + 1, y: bridge.y },
      { x: bridge.x, y: bridge.y - 1 },
      { x: bridge.x, y: bridge.y + 1 }
    ]);
    const wallOptions = compatibleWallOptions(slot.gridSize, reserved);

    wallOptions.forEach((walls, wallsIndex) => {
      const fixedPaths = buildMultiBridgeFixedPaths(slot.gridSize, spec.bridges, walls, spec.seed + wallsIndex);
      if (!fixedPaths) {
        return;
      }

      const built = buildBlueprintFromRemainingComponents({
        family: 'multi-bridge',
        gridSize: slot.gridSize,
        pairTarget: slot.pairTarget,
        fixedPaths,
        walls,
        bridges: spec.bridges,
        seed: specIndex * 89 + wallsIndex
      });
      if (built) {
        blueprints.push(built);
      }
    });
  });

  enumerateLegacyMultiBridgeSpecs(slot.gridSize).forEach((spec, specIndex) => {
    const built = buildBlueprintFromRemainingComponents({
      family: 'multi-bridge',
      gridSize: slot.gridSize,
      pairTarget: slot.pairTarget,
      fixedPaths: [
        pathFromCells('bridge-main', PALETTE[0], spec.mainPath),
        pathFromCells('bridge-cross-a', PALETTE[1], spec.crossPaths[0]),
        pathFromCells('bridge-cross-b', PALETTE[2], spec.crossPaths[1])
      ],
      walls: [],
      bridges: spec.bridges,
      seed: 5000 + specIndex
    });
    if (built) {
      blueprints.push(built);
    }
  });

  return blueprints;
};

const enumerateWallTopologies = (gridSize: number): WallTopology[] => {
  const topologies = new Map<string, WallTopology>();

  WALL_SHAPES.forEach((shape) => {
    enumerateTransforms(shape.cells).forEach((cells) => {
      const bounds = boundsForPoints(cells);
      const width = bounds.xEnd - bounds.xStart + 1;
      const height = bounds.yEnd - bounds.yStart + 1;

      for (let offsetY = 0; offsetY <= gridSize - height; offsetY += 1) {
        for (let offsetX = 0; offsetX <= gridSize - width; offsetX += 1) {
          const translated = cells.map((cell) => ({
            x: cell.x - bounds.xStart + offsetX,
            y: cell.y - bounds.yStart + offsetY
          }));
          const unique = uniqueSortedPoints(translated);
          const signature = unique.map(pointKey).join('|');
          if (topologies.has(signature)) {
            continue;
          }

          if (unique.length < 3) {
            continue;
          }

          const wallLevel = {
            gridSize,
            walls: unique
          };
          if (!isPlayableAreaConnected(wallLevel) || hasFullWallDivider(wallLevel)) {
            continue;
          }

          topologies.set(signature, {
            id: `${shape.id}:${signature}`,
            walls: unique
          });
        }
      }
    });
  });

  return [...topologies.values()].sort((left, right) => left.id.localeCompare(right.id));
};

const compatibleWallOptions = (gridSize: number, reservedPoints: Point[]): Point[][] => {
  const reserved = new Set(reservedPoints.map(pointKey));
  const topologies = enumerateWallTopologies(gridSize)
    .filter((topology) => topology.walls.every((wall) => !reserved.has(pointKey(wall))))
    .slice(0, MAX_BRIDGE_WALL_OPTIONS)
    .map((topology) => topology.walls);

  return [[], ...topologies];
};

const buildWallGuideVariants = (gridSize: number, walls: Point[], pairTarget: number, seed: number): LevelSolutionPath[][] => {
  const plans = enumerateWallGuidePlans(gridSize, walls, seed);
  const variants = new Map<string, LevelSolutionPath[]>();

  plans.slice(0, MAX_WALL_GUIDE_VARIANTS).forEach((plan, index) => {
    const path = buildAnchoredPath({
      gridSize,
      walls,
      reserved: new Set<string>(),
      plan,
      seed: seed + index
    });
    if (!path || path.length < gridSize + 1) {
      return;
    }

    const fixedPaths = [pathFromCells(`wall-guide-${index + 1}`, PALETTE[index % PALETTE.length], path)];
    variants.set(fixedPathsSignature(fixedPaths), fixedPaths);
  });

  if (pairTarget >= 6 || gridSize >= 6) {
    const builtSingles = [...variants.values()].slice(0, 6);
    builtSingles.forEach((first, firstIndex) => {
      const reserved = new Set<string>(walls.map(pointKey));
      first[0].cells.forEach((cell) => reserved.add(pointKey(cell)));

      plans.slice(firstIndex + 1, MAX_WALL_GUIDE_VARIANTS + 2).forEach((plan, secondIndex) => {
        const path = buildAnchoredPath({
          gridSize,
          walls,
          reserved,
          plan,
          seed: seed + firstIndex + secondIndex + 11
        });
        if (!path || path.length < gridSize + 1) {
          return;
        }

        const second = pathFromCells(
          `wall-guide-${firstIndex + 1}-${secondIndex + 1}`,
          PALETTE[(firstIndex + secondIndex + 1) % PALETTE.length],
          path
        );
        const combined = [...first, second];
        variants.set(fixedPathsSignature(combined), combined);
      });
    });
  }

  return [...variants.values()];
};

const enumerateWallGuidePlans = (gridSize: number, walls: Point[], seed: number): PathPlan[] => {
  const wallKeys = new Set(walls.map(pointKey));
  const pressureCells = openCellsAdjacentToWalls(gridSize, wallKeys).slice(0, 6);
  const bounds = boundsForPoints(walls);
  const center = {
    x: Math.floor((bounds.xStart + bounds.xEnd) / 2),
    y: Math.floor((bounds.yStart + bounds.yEnd) / 2)
  };
  const edges = boundaryCellsByEdge(gridSize, wallKeys);
  const edgePairs: Array<[keyof ReturnType<typeof boundaryCellsByEdge>, keyof ReturnType<typeof boundaryCellsByEdge>]> = [
    ['left', 'right'],
    ['top', 'bottom'],
    ['left', 'bottom'],
    ['top', 'right'],
    ['right', 'bottom'],
    ['left', 'top']
  ];
  const plans = new Map<string, PathPlan>();

  edgePairs.forEach(([fromEdge, toEdge], edgeIndex) => {
    const starts = sortByDistanceFromCenter(edges[fromEdge], center).slice(0, 3);
    const ends = sortByDistanceFromCenter(edges[toEdge], center).slice(0, 3);
    starts.forEach((start, startIndex) => {
      ends.forEach((end, endIndex) => {
        if (pointsEqual(start, end)) {
          return;
        }

        pressureCells.forEach((first, pressureIndex) => {
          const single = normalizePlan({
            start,
            via: [first],
            end
          });
          if (single) {
            const signature = pathPlanSignature(single);
            plans.set(signature, single);
          }

          if (pressureCells.length > 1) {
            const second = pressureCells[(pressureIndex + edgeIndex + startIndex + endIndex + seed + 1) % pressureCells.length];
            const double = normalizePlan({
              start,
              via: [first, second],
              end
            });
            if (double) {
              plans.set(pathPlanSignature(double), double);
            }
          }
        });
      });
    });
  });

  return [...plans.values()].sort((left, right) => pathPlanScore(right) - pathPlanScore(left));
};

const enumerateSingleBridgeSpecs = (
  gridSize: number
): Array<{ bridge: Point; orientation: Axis; seed: number }> => {
  const specs: Array<{ bridge: Point; orientation: Axis; seed: number }> = [];
  let seed = 0;

  for (let y = 1; y < gridSize - 1; y += 1) {
    for (let x = 1; x < gridSize - 1; x += 1) {
      specs.push({ bridge: { x, y }, orientation: 'horizontal', seed: seed++ });
      specs.push({ bridge: { x, y }, orientation: 'vertical', seed: seed++ });
    }
  }

  return specs;
};

const enumerateLegacySingleBridgeSpecs = (
  gridSize: number
): Array<{
  bridge: Point;
  horizontalPath: Point[];
  orientation: Axis;
  verticalPath: Point[];
}> => {
  const specs: Array<{
    bridge: Point;
    horizontalPath: Point[];
    orientation: Axis;
    verticalPath: Point[];
  }> = [];

  // Keep a straight-line fallback pool. The higher-turn routed builder wins
  // when it can, but content generation still needs a reliable bridge baseline.

  for (let y = 1; y < gridSize - 1; y += 1) {
    for (let x = 1; x < gridSize - 1; x += 1) {
      const bridge = { x, y };
      const horizontalSpans = [
        { start: 0, end: Math.min(gridSize - 1, x + 1) },
        { start: Math.max(0, x - 1), end: gridSize - 1 },
        { start: 0, end: Math.max(x, gridSize - 2) }
      ];
      const verticalSpans = [
        { start: 0, end: Math.min(gridSize - 1, y + 1) },
        { start: Math.max(0, y - 1), end: gridSize - 1 },
        { start: 0, end: Math.min(gridSize - 1, y + 2) },
        { start: Math.max(0, y - 2), end: gridSize - 1 }
      ];

      horizontalSpans.forEach((horizontal) => {
        verticalSpans.forEach((vertical) => {
          if (!spanContains(horizontal.start, horizontal.end, x) || !spanContains(vertical.start, vertical.end, y)) {
            return;
          }

          const horizontalPath = buildLineCells({ x: horizontal.start, y }, { x: horizontal.end, y });
          const verticalPath = buildLineCells({ x, y: vertical.start }, { x, y: vertical.end });
          if (horizontalPath.length < 2 || verticalPath.length < 2) {
            return;
          }

          if (horizontalPath.length === gridSize && verticalPath.length === gridSize) {
            return;
          }

          specs.push({
            bridge,
            horizontalPath,
            orientation: 'horizontal',
            verticalPath
          });
        });
      });
    }
  }

  return specs;
};

const buildSingleBridgeFixedPaths = (
  gridSize: number,
  bridge: Point,
  walls: Point[],
  seed: number
): LevelSolutionPath[] | null => {
  const rowOffsets = preferredOffsets(bridge.y, gridSize);
  const columnOffsets = preferredOffsets(bridge.x, gridSize);
  const bridgeKey = pointKey(bridge);
  const bridgeKeys = new Set<string>([bridgeKey]);
  const baseReserved = new Set<string>(walls.map(pointKey));
  let best: LevelSolutionPath[] | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  rowOffsets.forEach((startRow, rowIndex) => {
    rowOffsets.forEach((endRow, endIndex) => {
      columnOffsets.forEach((startColumn, columnIndex) => {
        columnOffsets.forEach((endColumn, columnEndIndex) => {
          if (bridge.x <= 0 || bridge.x >= gridSize - 1 || bridge.y <= 0 || bridge.y >= gridSize - 1) {
            return;
          }

          const horizontalPlan = normalizePlan({
            start: { x: 0, y: startRow },
            via: [
              { x: Math.max(0, bridge.x - 2), y: startRow },
              { x: bridge.x - 1, y: bridge.y },
              bridge,
              { x: bridge.x + 1, y: bridge.y },
              { x: Math.min(gridSize - 1, bridge.x + 2), y: endRow }
            ],
            end: { x: gridSize - 1, y: endRow }
          });
          const verticalPlan = normalizePlan({
            start: { x: startColumn, y: 0 },
            via: [
              { x: startColumn, y: Math.max(0, bridge.y - 2) },
              { x: bridge.x, y: bridge.y - 1 },
              bridge,
              { x: bridge.x, y: bridge.y + 1 },
              { x: endColumn, y: Math.min(gridSize - 1, bridge.y + 2) }
            ],
            end: { x: endColumn, y: gridSize - 1 }
          });

          if (!horizontalPlan || !verticalPlan) {
            return;
          }

          const horizontalPath = buildAnchoredPath({
            gridSize,
            walls,
            reserved: new Set(baseReserved),
            plan: horizontalPlan,
            bridgeKeys,
            seed: seed + rowIndex + endIndex
          });
          if (!horizontalPath) {
            return;
          }

          const reserved = new Set(baseReserved);
          horizontalPath.forEach((cell) => reserved.add(pointKey(cell)));
          reserved.delete(bridgeKey);

          const verticalPath = buildAnchoredPath({
            gridSize,
            walls,
            reserved,
            plan: verticalPlan,
            bridgeKeys,
            seed: seed + columnIndex + columnEndIndex + 17
          });
          if (!verticalPath) {
            return;
          }

          const pairPaths = [
            pathFromCells('bridge-horizontal', PALETTE[0], horizontalPath),
            pathFromCells('bridge-vertical', PALETTE[1], verticalPath)
          ];
          const score = horizontalPath.length + verticalPath.length + estimateTurnCount(horizontalPath) * 8 + estimateTurnCount(verticalPath) * 8;
          if (score > bestScore) {
            best = pairPaths;
            bestScore = score;
          }
        });
      });
    });
  });

  return best;
};

const enumerateMultiBridgeSpecs = (
  gridSize: number
): Array<{ bridges: BridgeDefinition[]; seed: number }> => {
  const specs: Array<{ bridges: BridgeDefinition[]; seed: number }> = [];
  let seed = 0;

  for (let y = 1; y < gridSize - 1; y += 1) {
    for (let leftX = 1; leftX < gridSize - 3; leftX += 1) {
      for (let rightX = leftX + 2; rightX < gridSize - 1; rightX += 1) {
        specs.push({
          bridges: [
            { x: leftX, y, orientation: 'horizontal' },
            { x: rightX, y, orientation: 'horizontal' }
          ],
          seed: seed++
        });
      }
    }
  }

  for (let x = 1; x < gridSize - 1; x += 1) {
    for (let topY = 1; topY < gridSize - 3; topY += 1) {
      for (let bottomY = topY + 2; bottomY < gridSize - 1; bottomY += 1) {
        specs.push({
          bridges: [
            { x, y: topY, orientation: 'vertical' },
            { x, y: bottomY, orientation: 'vertical' }
          ],
          seed: seed++
        });
      }
    }
  }

  return specs;
};

const enumerateLegacyMultiBridgeSpecs = (
  gridSize: number
): Array<{
  bridges: BridgeDefinition[];
  crossPaths: [Point[], Point[]];
  mainPath: Point[];
}> => {
  const specs: Array<{
    bridges: BridgeDefinition[];
    crossPaths: [Point[], Point[]];
    mainPath: Point[];
  }> = [];

  // These legacy specs intentionally leave enough residual regions for the
  // segment allocator to finish the board on smaller multi-bridge slots.

  for (let y = 1; y < gridSize - 1; y += 1) {
    for (let leftX = 1; leftX < gridSize - 3; leftX += 1) {
      for (let rightX = leftX + 2; rightX < gridSize - 1; rightX += 1) {
        const mainPath = buildLineCells({ x: 0, y }, { x: gridSize - 1, y });
        const topCrossA = buildLineCells({ x: leftX, y: 0 }, { x: leftX, y: Math.min(gridSize - 1, y + 1) });
        const topCrossB = buildLineCells({ x: rightX, y: Math.max(0, y - 1) }, { x: rightX, y: gridSize - 1 });
        if (topCrossA.length >= 2 && topCrossB.length >= 2) {
          specs.push({
            bridges: [
              { x: leftX, y, orientation: 'horizontal' },
              { x: rightX, y, orientation: 'horizontal' }
            ],
            crossPaths: [topCrossA, topCrossB],
            mainPath
          });
        }

        const bottomCrossA = buildLineCells({ x: leftX, y: Math.max(0, y - 1) }, { x: leftX, y: gridSize - 1 });
        const bottomCrossB = buildLineCells({ x: rightX, y: 0 }, { x: rightX, y: Math.min(gridSize - 1, y + 1) });
        if (bottomCrossA.length >= 2 && bottomCrossB.length >= 2) {
          specs.push({
            bridges: [
              { x: leftX, y, orientation: 'horizontal' },
              { x: rightX, y, orientation: 'horizontal' }
            ],
            crossPaths: [bottomCrossA, bottomCrossB],
            mainPath
          });
        }
      }
    }
  }

  for (let x = 1; x < gridSize - 1; x += 1) {
    for (let topY = 1; topY < gridSize - 3; topY += 1) {
      for (let bottomY = topY + 2; bottomY < gridSize - 1; bottomY += 1) {
        const mainPath = buildLineCells({ x, y: 0 }, { x, y: gridSize - 1 });
        const leftCrossA = buildLineCells({ x: 0, y: topY }, { x: Math.min(gridSize - 1, x + 1), y: topY });
        const leftCrossB = buildLineCells({ x: Math.max(0, x - 1), y: bottomY }, { x: gridSize - 1, y: bottomY });
        if (leftCrossA.length >= 2 && leftCrossB.length >= 2) {
          specs.push({
            bridges: [
              { x, y: topY, orientation: 'vertical' },
              { x, y: bottomY, orientation: 'vertical' }
            ],
            crossPaths: [leftCrossA, leftCrossB],
            mainPath
          });
        }

        const rightCrossA = buildLineCells({ x: Math.max(0, x - 1), y: topY }, { x: gridSize - 1, y: topY });
        const rightCrossB = buildLineCells({ x: 0, y: bottomY }, { x: Math.min(gridSize - 1, x + 1), y: bottomY });
        if (rightCrossA.length >= 2 && rightCrossB.length >= 2) {
          specs.push({
            bridges: [
              { x, y: topY, orientation: 'vertical' },
              { x, y: bottomY, orientation: 'vertical' }
            ],
            crossPaths: [rightCrossA, rightCrossB],
            mainPath
          });
        }
      }
    }
  }

  return specs;
};

const buildMultiBridgeFixedPaths = (
  gridSize: number,
  bridges: BridgeDefinition[],
  walls: Point[],
  seed: number
): LevelSolutionPath[] | null => {
  if (bridges.length !== 2) {
    return null;
  }

  const wallKeys = new Set(walls.map(pointKey));
  const bridgeKeys = new Set(bridges.map(pointKey));
  const baseReserved = new Set(walls.map(pointKey));
  let best: LevelSolutionPath[] | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;

  if (bridges[0].orientation === 'horizontal') {
    const [leftBridge, rightBridge] = [...bridges].sort((left, right) => left.x - right.x);
    const rowOffsets = preferredOffsets(leftBridge.y, gridSize);
    const columnOffsets = preferredOffsets(Math.floor((leftBridge.x + rightBridge.x) / 2), gridSize);
    const middleOffsets = preferredOffsets(leftBridge.y, gridSize).filter((value) => value !== leftBridge.y);

    rowOffsets.forEach((startRow, startIndex) => {
      rowOffsets.forEach((endRow, endIndex) => {
        middleOffsets.forEach((middleRow, middleIndex) => {
          const mainPlan = normalizePlan({
            start: { x: 0, y: startRow },
            via: [
              { x: Math.max(0, leftBridge.x - 2), y: startRow },
              { x: leftBridge.x - 1, y: leftBridge.y },
              leftBridge,
              { x: leftBridge.x + 1, y: leftBridge.y },
              { x: Math.floor((leftBridge.x + rightBridge.x) / 2), y: middleRow },
              { x: rightBridge.x - 1, y: rightBridge.y },
              rightBridge,
              { x: rightBridge.x + 1, y: rightBridge.y },
              { x: Math.min(gridSize - 1, rightBridge.x + 2), y: endRow }
            ],
            end: { x: gridSize - 1, y: endRow }
          });

          if (!mainPlan) {
            return;
          }

          const mainPath = buildAnchoredPath({
            gridSize,
            walls,
            reserved: new Set(baseReserved),
            plan: mainPlan,
            bridgeKeys,
            seed: seed + startIndex + endIndex + middleIndex
          });
          if (!mainPath) {
            return;
          }

          const reservedAfterMain = new Set(baseReserved);
          mainPath.forEach((cell) => reservedAfterMain.add(pointKey(cell)));
          bridges.forEach((bridge) => reservedAfterMain.delete(pointKey(bridge)));

          const crossPaths: Point[][] = [];
          const crossConfigs = [
            {
              bridge: leftBridge,
              startColumn: columnOffsets[(startIndex + middleIndex) % columnOffsets.length],
              endColumn: columnOffsets[(startIndex + 1) % columnOffsets.length]
            },
            {
              bridge: rightBridge,
              startColumn: columnOffsets[(endIndex + middleIndex + 2) % columnOffsets.length],
              endColumn: columnOffsets[(endIndex + 3) % columnOffsets.length]
            }
          ];

          let failed = false;
          crossConfigs.forEach((config, crossIndex) => {
            if (failed) {
              return;
            }

            const crossPlan = normalizePlan({
              start: { x: config.startColumn, y: 0 },
              via: [
                { x: config.startColumn, y: Math.max(0, config.bridge.y - 2) },
                { x: config.bridge.x, y: config.bridge.y - 1 },
                config.bridge,
                { x: config.bridge.x, y: config.bridge.y + 1 },
                { x: config.endColumn, y: Math.min(gridSize - 1, config.bridge.y + 2) }
              ],
              end: { x: config.endColumn, y: gridSize - 1 }
            });

            if (!crossPlan) {
              failed = true;
              return;
            }

            const crossPath = buildAnchoredPath({
              gridSize,
              walls,
              reserved: reservedAfterMain,
              plan: crossPlan,
              bridgeKeys,
              seed: seed + crossIndex + startIndex + endIndex + 31
            });
            if (!crossPath) {
              failed = true;
              return;
            }

            crossPath.forEach((cell) => reservedAfterMain.add(pointKey(cell)));
            bridges.forEach((bridge) => reservedAfterMain.delete(pointKey(bridge)));
            crossPaths.push(crossPath);
          });

          if (failed || crossPaths.length !== 2) {
            return;
          }

          const fixedPaths = [
            pathFromCells('bridge-main', PALETTE[0], mainPath),
            pathFromCells('bridge-cross-a', PALETTE[1], crossPaths[0]),
            pathFromCells('bridge-cross-b', PALETTE[2], crossPaths[1])
          ];
          const score =
            fixedPaths.reduce((sum, path) => sum + path.cells.length, 0) +
            fixedPaths.reduce((sum, path) => sum + estimateTurnCount(path.cells) * 10, 0);
          if (score > bestScore) {
            best = fixedPaths;
            bestScore = score;
          }
        });
      });
    });

    return best ?? buildFallbackMultiBridgePaths(gridSize, bridges, seed);
  }

  const [topBridge, bottomBridge] = [...bridges].sort((left, right) => left.y - right.y);
  const columnOffsets = preferredOffsets(topBridge.x, gridSize);
  const rowOffsets = preferredOffsets(Math.floor((topBridge.y + bottomBridge.y) / 2), gridSize);
  const middleOffsets = preferredOffsets(topBridge.x, gridSize).filter((value) => value !== topBridge.x);

  columnOffsets.forEach((startColumn, startIndex) => {
    columnOffsets.forEach((endColumn, endIndex) => {
      middleOffsets.forEach((middleColumn, middleIndex) => {
        const mainPlan = normalizePlan({
          start: { x: startColumn, y: 0 },
          via: [
            { x: startColumn, y: Math.max(0, topBridge.y - 2) },
            { x: topBridge.x, y: topBridge.y - 1 },
            topBridge,
            { x: topBridge.x, y: topBridge.y + 1 },
            { x: middleColumn, y: Math.floor((topBridge.y + bottomBridge.y) / 2) },
            { x: bottomBridge.x, y: bottomBridge.y - 1 },
            bottomBridge,
            { x: bottomBridge.x, y: bottomBridge.y + 1 },
            { x: endColumn, y: Math.min(gridSize - 1, bottomBridge.y + 2) }
          ],
          end: { x: endColumn, y: gridSize - 1 }
        });

        if (!mainPlan) {
          return;
        }

        const mainPath = buildAnchoredPath({
          gridSize,
          walls,
          reserved: new Set(baseReserved),
          plan: mainPlan,
          bridgeKeys,
          seed: seed + startIndex + endIndex + middleIndex
        });
        if (!mainPath) {
          return;
        }

        const reservedAfterMain = new Set(baseReserved);
        mainPath.forEach((cell) => reservedAfterMain.add(pointKey(cell)));
        bridges.forEach((bridge) => reservedAfterMain.delete(pointKey(bridge)));

        const crossPaths: Point[][] = [];
        const crossConfigs = [
          {
            bridge: topBridge,
            startRow: rowOffsets[(startIndex + middleIndex) % rowOffsets.length],
            endRow: rowOffsets[(startIndex + 1) % rowOffsets.length]
          },
          {
            bridge: bottomBridge,
            startRow: rowOffsets[(endIndex + middleIndex + 2) % rowOffsets.length],
            endRow: rowOffsets[(endIndex + 3) % rowOffsets.length]
          }
        ];

        let failed = false;
        crossConfigs.forEach((config, crossIndex) => {
          if (failed) {
            return;
          }

          const crossPlan = normalizePlan({
            start: { x: 0, y: config.startRow },
            via: [
              { x: Math.max(0, config.bridge.x - 2), y: config.startRow },
              { x: config.bridge.x - 1, y: config.bridge.y },
              config.bridge,
              { x: config.bridge.x + 1, y: config.bridge.y },
              { x: Math.min(gridSize - 1, config.bridge.x + 2), y: config.endRow }
            ],
            end: { x: gridSize - 1, y: config.endRow }
          });

          if (!crossPlan) {
            failed = true;
            return;
          }

          const crossPath = buildAnchoredPath({
            gridSize,
            walls,
            reserved: reservedAfterMain,
            plan: crossPlan,
            bridgeKeys,
            seed: seed + crossIndex + startIndex + endIndex + 31
          });
          if (!crossPath) {
            failed = true;
            return;
          }

          crossPath.forEach((cell) => reservedAfterMain.add(pointKey(cell)));
          bridges.forEach((bridge) => reservedAfterMain.delete(pointKey(bridge)));
          crossPaths.push(crossPath);
        });

        if (failed || crossPaths.length !== 2) {
          return;
        }

        const fixedPaths = [
          pathFromCells('bridge-main', PALETTE[0], mainPath),
          pathFromCells('bridge-cross-a', PALETTE[1], crossPaths[0]),
          pathFromCells('bridge-cross-b', PALETTE[2], crossPaths[1])
        ];
        const score =
          fixedPaths.reduce((sum, path) => sum + path.cells.length, 0) +
          fixedPaths.reduce((sum, path) => sum + estimateTurnCount(path.cells) * 10, 0);
        if (score > bestScore) {
          best = fixedPaths;
          bestScore = score;
        }
      });
    });
  });

  return best ?? buildFallbackMultiBridgePaths(gridSize, bridges, seed);
};

const buildFallbackMultiBridgePaths = (
  gridSize: number,
  bridges: BridgeDefinition[],
  seed: number
): LevelSolutionPath[] | null => {
  if (bridges.length !== 2) {
    return null;
  }

  if (bridges[0].orientation === 'horizontal') {
    const [leftBridge, rightBridge] = [...bridges].sort((left, right) => left.x - right.x);
    const mainPath = buildLineCells({ x: 0, y: leftBridge.y }, { x: gridSize - 1, y: leftBridge.y });
    const crossA = buildLineCells({ x: leftBridge.x, y: 0 }, { x: leftBridge.x, y: gridSize - 1 });
    const crossB = buildLineCells({ x: rightBridge.x, y: 0 }, { x: rightBridge.x, y: gridSize - 1 });
    if (mainPath.length < 2 || crossA.length < 2 || crossB.length < 2) {
      return null;
    }
    return [
      pathFromCells('bridge-main', PALETTE[0], mainPath),
      pathFromCells('bridge-cross-a', PALETTE[1], crossA),
      pathFromCells('bridge-cross-b', PALETTE[2], crossB)
    ];
  }

  const [topBridge, bottomBridge] = [...bridges].sort((left, right) => left.y - right.y);
  const mainPath = buildLineCells({ x: topBridge.x, y: 0 }, { x: topBridge.x, y: gridSize - 1 });
  const crossA = buildLineCells({ x: 0, y: topBridge.y }, { x: gridSize - 1, y: topBridge.y });
  const crossB = buildLineCells({ x: 0, y: bottomBridge.y }, { x: gridSize - 1, y: bottomBridge.y });
  if (mainPath.length < 2 || crossA.length < 2 || crossB.length < 2) {
    return null;
  }
  return [
    pathFromCells('bridge-main', PALETTE[0], mainPath),
    pathFromCells('bridge-cross-a', PALETTE[1], crossA),
    pathFromCells('bridge-cross-b', PALETTE[2], crossB)
  ];
};

const buildAnchoredPath = ({
  bridgeKeys = new Set<string>(),
  gridSize,
  plan,
  reserved,
  seed,
  walls
}: {
  bridgeKeys?: Set<string>;
  gridSize: number;
  plan: PathPlan;
  reserved: Set<string>;
  seed: number;
  walls: Point[];
}): Point[] | null => {
  // Plans are stitched segment-by-segment so we can force bridge crossings and
  // wall-adjacent detours without writing a separate full-board solver.
  const path: Point[] = [clonePoint(plan.start)];
  const localReserved = new Set(reserved);
  const wallKeys = new Set(walls.map(pointKey));
  const anchors = [plan.start, ...plan.via, plan.end];

  for (let anchorIndex = 1; anchorIndex < anchors.length; anchorIndex += 1) {
    const current = anchors[anchorIndex - 1];
    const target = anchors[anchorIndex];
    const segment = findPreferredPath({
      gridSize,
      start: current,
      end: target,
      reserved: localReserved,
      wallKeys,
      bridgeKeys,
      seed: seed + anchorIndex
    });
    if (!segment) {
      return null;
    }

    segment.slice(1).forEach((cell) => {
      path.push(clonePoint(cell));
    });

    segment.slice(0, -1).forEach((cell) => {
      localReserved.add(pointKey(cell));
    });
  }

  if (path.length < 2) {
    return null;
  }

  const seen = new Set<string>();
  for (const cell of path) {
    const key = pointKey(cell);
    if (seen.has(key) && !bridgeKeys.has(key)) {
      return null;
    }
    seen.add(key);
  }

  return path;
};

const findPreferredPath = ({
  bridgeKeys,
  end,
  gridSize,
  reserved,
  seed,
  start,
  wallKeys
}: {
  bridgeKeys: Set<string>;
  end: Point;
  gridSize: number;
  reserved: Set<string>;
  seed: number;
  start: Point;
  wallKeys: Set<string>;
}): Point[] | null => {
  const startKey = pointKey(start);
  const endKey = pointKey(end);
  const queue: Point[] = [start];
  const parents = new Map<string, string | null>([[startKey, null]]);
  const points = new Map<string, Point>([[startKey, clonePoint(start)]]);

  while (queue.length > 0) {
    const current = queue.shift() as Point;
    const currentKey = pointKey(current);
    if (currentKey === endKey) {
      const path: Point[] = [];
      let cursor: string | null = currentKey;
      while (cursor) {
        path.push(clonePoint(points.get(cursor) as Point));
        cursor = parents.get(cursor) ?? null;
      }
      return path.reverse();
    }

    const neighbors = cardinalNeighbors(current, gridSize)
      .filter((neighbor) => {
        const neighborKey = pointKey(neighbor);
        if (wallKeys.has(neighborKey)) {
          return false;
        }
        if (neighborKey !== endKey && reserved.has(neighborKey) && !bridgeKeys.has(neighborKey)) {
          return false;
        }
        return !parents.has(neighborKey);
      })
      .sort((left, right) => {
        const leftScore = neighborPreference(left, end, gridSize, wallKeys, bridgeKeys, seed);
        const rightScore = neighborPreference(right, end, gridSize, wallKeys, bridgeKeys, seed);
        return rightScore - leftScore;
      });

    neighbors.forEach((neighbor) => {
      const neighborKey = pointKey(neighbor);
      parents.set(neighborKey, currentKey);
      points.set(neighborKey, clonePoint(neighbor));
      queue.push(neighbor);
    });
  }

  return null;
};

const neighborPreference = (
  point: Point,
  end: Point,
  gridSize: number,
  wallKeys: Set<string>,
  bridgeKeys: Set<string>,
  seed: number
): number => {
  const distance = Math.abs(point.x - end.x) + Math.abs(point.y - end.y);
  const wallAdjacency = cardinalNeighbors(point, gridSize).filter((neighbor) => wallKeys.has(pointKey(neighbor))).length;
  const edgeBonus = point.x === 0 || point.y === 0 || point.x === gridSize - 1 || point.y === gridSize - 1 ? 1 : 0;
  const bridgeBonus = bridgeKeys.has(pointKey(point)) ? 2 : 0;
  return wallAdjacency * 12 + edgeBonus * 4 + bridgeBonus * 8 - distance * 10 - ((point.x + point.y + seed) % 3);
};

const buildBlueprintFromRemainingComponents = ({
  bridges,
  family,
  fixedPaths,
  gridSize,
  pairTarget,
  seed,
  walls
}: {
  bridges: BridgeDefinition[];
  family: BlueprintFamily;
  fixedPaths: LevelSolutionPath[];
  gridSize: number;
  pairTarget: number;
  seed: number;
  walls: Point[];
}): BuiltBlueprint | null => {
  if (!isPlayableAreaConnected({ gridSize, walls }) || hasFullWallDivider({ gridSize, walls })) {
    return null;
  }

  const blocked = new Set<string>(walls.map(pointKey));
  fixedPaths.forEach((path) => {
    path.cells.forEach((cell) => blocked.add(pointKey(cell)));
  });

  const components = buildPlayableComponents(gridSize, blocked);
  const traversals = components.map((component, index) => buildComponentTraversal(component, seed + index)).filter(
    (cells): cells is Point[] => cells !== null
  );

  if (traversals.length !== components.length) {
    return null;
  }

  return buildBlueprintFromFixedAndRegions({
    family,
    gridSize,
    pairTarget,
    fixedPaths,
    regionTraversals: traversals,
    walls,
    bridges,
    seed
  });
};

const buildBlueprintFromFixedAndRegions = ({
  bridges,
  family,
  fixedPaths,
  gridSize,
  pairTarget,
  regionTraversals,
  seed,
  walls
}: {
  bridges: BridgeDefinition[];
  family: BlueprintFamily;
  fixedPaths: LevelSolutionPath[];
  gridSize: number;
  pairTarget: number;
  regionTraversals: Point[][];
  seed: number;
  walls: Point[];
}): BuiltBlueprint | null => {
  const nonEmptyTraversals = regionTraversals.filter((cells) => cells.length > 0);
  const extraPathCount = pairTarget - fixedPaths.length;
  const segmentCounts = allocateTraversalSegments(
    nonEmptyTraversals.map((cells) => cells.length),
    extraPathCount,
    seed
  );

  if (!segmentCounts) {
    return null;
  }

  let colorIndex = fixedPaths.length;
  const derivedPaths = nonEmptyTraversals.flatMap((cells, traversalIndex) =>
    splitIntoSegments(cells, segmentCounts[traversalIndex], seed + traversalIndex).map((segment, segmentIndex) => {
      const color = PALETTE[colorIndex % PALETTE.length];
      colorIndex += 1;
      return pathFromCells(`${family}-${traversalIndex + 1}-${segmentIndex + 1}`, color, segment);
    })
  );

  const paths = [...fixedPaths, ...derivedPaths];
  if (paths.length !== pairTarget) {
    return null;
  }

  const topologySignature = JSON.stringify({
    family,
    gridSize,
    bridgeKeys: bridges.map((bridge) => `${bridge.x},${bridge.y},${bridge.orientation}`).sort(),
    wallKeys: walls.map(pointKey).sort(),
    pathLengths: paths.map((path) => path.cells.length).sort((left, right) => left - right),
    pathTurns: paths.map((path) => estimateTurnCount(path.cells)).sort((left, right) => left - right)
  });

  return {
    family,
    bridges: bridges.map((bridge) => ({ ...bridge })),
    gridSize,
    paths,
    topologySignature,
    walls: walls.map(clonePoint)
  };
};

const buildPlayableComponents = (gridSize: number, blocked: Set<string>): Point[][] => {
  const visited = new Set<string>();
  const components: Point[][] = [];

  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const start = { x, y };
      const key = pointKey(start);
      if (blocked.has(key) || visited.has(key)) {
        continue;
      }

      const queue = [start];
      const component: Point[] = [];
      visited.add(key);
      while (queue.length > 0) {
        const cell = queue.shift() as Point;
        component.push(cell);

        cardinalNeighbors(cell, gridSize).forEach((neighbor) => {
          const neighborKey = pointKey(neighbor);
          if (blocked.has(neighborKey) || visited.has(neighborKey)) {
            return;
          }

          visited.add(neighborKey);
          queue.push(neighbor);
        });
      }

      components.push(component);
    }
  }

  return components.sort((left, right) => right.length - left.length);
};

const buildComponentTraversal = (cells: Point[], seed: number): Point[] | null => {
  if (cells.length === 0) {
    return [];
  }

  if (cells.length < 2) {
    return null;
  }

  const bounds = boundsForPoints(cells);
  if (isFullRectangle(cells, bounds)) {
    return buildTraversalFromBounds(bounds, traversalModeForSeed(seed));
  }

  if (cells.length > MAX_HAMILTONIAN_COMPONENT_SIZE) {
    return null;
  }

  return findHamiltonianPath(cells, seed);
};

const traversalModeForSeed = (seed: number): TraversalMode =>
  (['row-forward', 'row-reverse', 'column-forward', 'column-reverse', 'spiral-forward', 'spiral-reverse'][
    seed % 6
  ] as TraversalMode);

const buildTraversalFromBounds = (bounds: Bounds, mode: TraversalMode): Point[] => {
  if (mode === 'spiral-forward' || mode === 'spiral-reverse') {
    const spiral = buildSpiralTraversal(bounds);
    return mode === 'spiral-reverse' ? spiral.reverse() : spiral;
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

const buildSpiralTraversal = (bounds: Bounds): Point[] => {
  const cells: Point[] = [];
  let left = bounds.xStart;
  let right = bounds.xEnd;
  let top = bounds.yStart;
  let bottom = bounds.yEnd;

  while (left <= right && top <= bottom) {
    for (let x = left; x <= right; x += 1) {
      cells.push({ x, y: top });
    }
    top += 1;

    for (let y = top; y <= bottom; y += 1) {
      cells.push({ x: right, y });
    }
    right -= 1;

    if (top <= bottom) {
      for (let x = right; x >= left; x -= 1) {
        cells.push({ x, y: bottom });
      }
      bottom -= 1;
    }

    if (left <= right) {
      for (let y = bottom; y >= top; y -= 1) {
        cells.push({ x: left, y });
      }
      left += 1;
    }
  }

  return cells;
};

const boundsForPoints = (points: Point[]): Bounds => ({
  xStart: Math.min(...points.map((point) => point.x)),
  xEnd: Math.max(...points.map((point) => point.x)),
  yStart: Math.min(...points.map((point) => point.y)),
  yEnd: Math.max(...points.map((point) => point.y))
});

const isFullRectangle = (points: Point[], bounds: Bounds): boolean =>
  points.length === (bounds.xEnd - bounds.xStart + 1) * (bounds.yEnd - bounds.yStart + 1);

const findHamiltonianPath = (cells: Point[], seed: number): Point[] | null => {
  const keySet = new Set(cells.map(pointKey));
  const neighbors = new Map<string, Point[]>();
  cells.forEach((cell) => {
    neighbors.set(
      pointKey(cell),
      cells
        .filter((candidate) => areAdjacent(cell, candidate))
        .sort((left, right) => neighborSortKey(left, seed) - neighborSortKey(right, seed))
    );
  });

  const starts = [...cells].sort((left, right) => {
    const degreeDiff = (neighbors.get(pointKey(left))?.length ?? 0) - (neighbors.get(pointKey(right))?.length ?? 0);
    return degreeDiff || neighborSortKey(left, seed) - neighborSortKey(right, seed);
  });

  const budget = { steps: 0 };
  for (const start of starts) {
    const visited = new Set<string>([pointKey(start)]);
    const path = searchHamiltonianPath(start, [clonePoint(start)], visited, keySet, neighbors, seed, budget);
    if (path) {
      return path;
    }
  }

  return null;
};

const searchHamiltonianPath = (
  current: Point,
  path: Point[],
  visited: Set<string>,
  allKeys: Set<string>,
  neighbors: Map<string, Point[]>,
  seed: number,
  budget: { steps: number }
): Point[] | null => {
  budget.steps += 1;
  if (budget.steps > MAX_HAMILTONIAN_SEARCH_STEPS) {
    return null;
  }

  if (path.length === allKeys.size) {
    return path.map(clonePoint);
  }

  if (!remainingCellsConnected(visited, allKeys, neighbors)) {
    return null;
  }

  const nextNeighbors = (neighbors.get(pointKey(current)) ?? [])
    .filter((neighbor) => !visited.has(pointKey(neighbor)))
    .sort((left, right) => {
      const leftDegree = (neighbors.get(pointKey(left)) ?? []).filter((candidate) => !visited.has(pointKey(candidate))).length;
      const rightDegree = (neighbors.get(pointKey(right)) ?? []).filter((candidate) => !visited.has(pointKey(candidate))).length;
      return leftDegree - rightDegree || neighborSortKey(left, seed) - neighborSortKey(right, seed);
    });

  for (const neighbor of nextNeighbors) {
    const key = pointKey(neighbor);
    visited.add(key);
    path.push(clonePoint(neighbor));
    const result = searchHamiltonianPath(neighbor, path, visited, allKeys, neighbors, seed, budget);
    if (result) {
      return result;
    }
    path.pop();
    visited.delete(key);
  }

  return null;
};

const remainingCellsConnected = (
  visited: Set<string>,
  allKeys: Set<string>,
  neighbors: Map<string, Point[]>
): boolean => {
  const remainingKeys = [...allKeys].filter((key) => !visited.has(key));
  if (remainingKeys.length <= 1) {
    return true;
  }

  const startKey = remainingKeys[0];
  const queue = [startKey];
  const seen = new Set<string>([startKey]);

  while (queue.length > 0) {
    const key = queue.shift() as string;
    (neighbors.get(key) ?? []).forEach((neighbor) => {
      const neighborKey = pointKey(neighbor);
      if (visited.has(neighborKey) || seen.has(neighborKey)) {
        return;
      }
      seen.add(neighborKey);
      queue.push(neighborKey);
    });
  }

  return seen.size === remainingKeys.length;
};

const neighborSortKey = (point: Point, seed: number): number => point.y * 100 + point.x + (seed % 11) * 0.01;

const allocateTraversalSegments = (lengths: number[], totalSegments: number, seed: number): number[] | null => {
  const minimumSegments = lengths.filter((length) => length > 0).length;
  if (totalSegments < minimumSegments) {
    return null;
  }

  const capacities = lengths.map((length) => Math.floor(length / 2));
  if (lengths.some((length, index) => length > 0 && capacities[index] === 0)) {
    return null;
  }

  if (capacities.reduce((sum, value) => sum + value, 0) < totalSegments) {
    return null;
  }

  const segments = lengths.map((length) => (length > 0 ? 1 : 0));
  let remaining = totalSegments - minimumSegments;

  while (remaining > 0) {
    let selected = -1;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < lengths.length; index += 1) {
      if (segments[index] >= capacities[index]) {
        continue;
      }

      const score = lengths[index] / (segments[index] + 1) + ((index + seed) % Math.max(lengths.length, 1)) * 0.01;
      if (score > bestScore) {
        bestScore = score;
        selected = index;
      }
    }

    if (selected === -1) {
      return null;
    }

    segments[selected] += 1;
    remaining -= 1;
  }

  return segments;
};

const splitIntoSegments = (cells: Point[], segmentCount: number, seed: number): Point[][] => {
  if (segmentCount === 0) {
    return [];
  }

  const lengths = splitEvenly(cells.length, segmentCount);
  if (seed % 2 === 1) {
    lengths.reverse();
  }

  if (lengths.some((length) => length < 2)) {
    return [];
  }

  const segments: Point[][] = [];
  let cursor = 0;
  lengths.forEach((length) => {
    segments.push(cells.slice(cursor, cursor + length).map(clonePoint));
    cursor += length;
  });

  return segments;
};

const enumerateTransforms = (cells: Point[]): Point[][] => {
  const normalized = uniqueSortedPoints(cells);
  const transforms = new Map<string, Point[]>();
  let working = normalized;

  for (let rotation = 0; rotation < 4; rotation += 1) {
    const rotated = normalizePoints(working);
    transforms.set(rotated.map(pointKey).join('|'), rotated);
    const mirrored = normalizePoints(rotated.map((cell) => ({ x: -cell.x, y: cell.y })));
    transforms.set(mirrored.map(pointKey).join('|'), mirrored);
    working = rotated.map((cell) => ({ x: -cell.y, y: cell.x }));
  }

  return [...transforms.values()];
};

const normalizePoints = (points: Point[]): Point[] => {
  const bounds = boundsForPoints(points);
  return uniqueSortedPoints(
    points.map((point) => ({
      x: point.x - bounds.xStart,
      y: point.y - bounds.yStart
    }))
  );
};

const uniqueSortedPoints = (points: Point[]): Point[] =>
  [...new Map(points.map((point) => [pointKey(point), clonePoint(point)])).values()].sort(
    (left, right) => left.y - right.y || left.x - right.x
  );

const openCellsAdjacentToWalls = (gridSize: number, wallKeys: Set<string>): Point[] => {
  const pressure = new Map<string, Point>();
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      const cell = { x, y };
      const key = pointKey(cell);
      if (wallKeys.has(key)) {
        continue;
      }
      const adjacent = cardinalNeighbors(cell, gridSize).some((neighbor) => wallKeys.has(pointKey(neighbor)));
      if (adjacent) {
        pressure.set(key, cell);
      }
    }
  }

  return [...pressure.values()];
};

const boundaryCellsByEdge = (gridSize: number, wallKeys: Set<string>) => ({
  top: Array.from({ length: gridSize }, (_, x) => ({ x, y: 0 })).filter((cell) => !wallKeys.has(pointKey(cell))),
  bottom: Array.from({ length: gridSize }, (_, x) => ({ x, y: gridSize - 1 })).filter((cell) => !wallKeys.has(pointKey(cell))),
  left: Array.from({ length: gridSize }, (_, y) => ({ x: 0, y })).filter((cell) => !wallKeys.has(pointKey(cell))),
  right: Array.from({ length: gridSize }, (_, y) => ({ x: gridSize - 1, y })).filter((cell) => !wallKeys.has(pointKey(cell)))
});

const sortByDistanceFromCenter = (points: Point[], center: Point): Point[] =>
  [...points].sort(
    (left, right) =>
      Math.abs(right.x - center.x) +
        Math.abs(right.y - center.y) -
        (Math.abs(left.x - center.x) + Math.abs(left.y - center.y)) ||
      left.y - right.y ||
      left.x - right.x
  );

const normalizePlan = (plan: PathPlan): PathPlan | null => {
  const anchors = [plan.start, ...plan.via, plan.end];
  const deduped: Point[] = [];

  anchors.forEach((anchor) => {
    if (deduped.length === 0 || !pointsEqual(deduped[deduped.length - 1], anchor)) {
      deduped.push(clonePoint(anchor));
    }
  });

  if (deduped.length < 2) {
    return null;
  }

  return {
    start: deduped[0],
    via: deduped.slice(1, -1),
    end: deduped[deduped.length - 1]
  };
};

const pathPlanSignature = (plan: PathPlan): string =>
  [plan.start, ...plan.via, plan.end].map(pointKey).join('|');

const pathPlanScore = (plan: PathPlan): number => {
  const anchors = [plan.start, ...plan.via, plan.end];
  const distance = anchors.reduce(
    (sum, point, index) =>
      index === 0 ? sum : sum + Math.abs(point.x - anchors[index - 1].x) + Math.abs(point.y - anchors[index - 1].y),
    0
  );
  return distance + plan.via.length * 6;
};

const fixedPathsSignature = (paths: LevelSolutionPath[]): string =>
  paths
    .map((path) => path.cells.map(pointKey).join('>'))
    .sort()
    .join('|');

const estimateTurnCount = (cells: Point[]): number => {
  let turns = 0;
  for (let index = 1; index < cells.length - 1; index += 1) {
    const previous = cells[index - 1];
    const current = cells[index];
    const next = cells[index + 1];
    const incomingAxis = previous.x === current.x ? 'vertical' : 'horizontal';
    const outgoingAxis = current.x === next.x ? 'vertical' : 'horizontal';
    if (incomingAxis !== outgoingAxis) {
      turns += 1;
    }
  }
  return turns;
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

const uniqueNumbers = (values: number[]): number[] => [...new Set(values)];

const preferredOffsets = (anchor: number, gridSize: number): number[] =>
  uniqueNumbers([anchor - 2, anchor + 2, anchor - 1, anchor + 1, anchor].map((value) => clamp(value, 0, gridSize - 1))).slice(
    0,
    3
  );

const cardinalNeighbors = (point: Point, gridSize: number): Point[] =>
  [
    { x: point.x + 1, y: point.y },
    { x: point.x - 1, y: point.y },
    { x: point.x, y: point.y + 1 },
    { x: point.x, y: point.y - 1 }
  ].filter((neighbor) => neighbor.x >= 0 && neighbor.y >= 0 && neighbor.x < gridSize && neighbor.y < gridSize);

const buildLineCells = (start: Point, end: Point): Point[] => {
  if (start.x === end.x) {
    const step = start.y <= end.y ? 1 : -1;
    return Array.from({ length: Math.abs(end.y - start.y) + 1 }, (_, index) => ({ x: start.x, y: start.y + step * index }));
  }

  const step = start.x <= end.x ? 1 : -1;
  return Array.from({ length: Math.abs(end.x - start.x) + 1 }, (_, index) => ({ x: start.x + step * index, y: start.y }));
};

const spanContains = (start: number, end: number, value: number): boolean => value >= start && value <= end;

const isOldCenteredBridgeTopology = (blueprint: BuiltBlueprint): boolean => {
  if (blueprint.bridges.length !== 1) {
    return false;
  }

  const bridge = blueprint.bridges[0];
  const center = Math.floor(blueprint.gridSize / 2);
  if (bridge.x !== center || bridge.y !== center) {
    return false;
  }

  const hasFullHorizontal = blueprint.paths.some(
    (path) => path.cells.length === blueprint.gridSize && path.cells.every((cell) => cell.y === bridge.y)
  );
  const hasFullVertical = blueprint.paths.some(
    (path) => path.cells.length === blueprint.gridSize && path.cells.every((cell) => cell.x === bridge.x)
  );

  return hasFullHorizontal && hasFullVertical;
};

const toLevelDefinition = (levelNumber: number, candidate: LevelCandidate, previousDifficulty: number): LevelDefinition => {
  const levelId = `level-${levelNumber}`;
  const seed = `${GENERATOR_SEED}-${levelNumber}`;
  const minimumDifficulty = Number.isFinite(previousDifficulty) ? previousDifficulty + 1 : candidate.analysis.difficultyScore;
  const difficultyScore = Math.max(candidate.analysis.difficultyScore, minimumDifficulty);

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
    bridges: blueprint.bridges.map((bridge) => ({ ...bridge })),
    difficultyScore,
    seed,
    solutionPaths
  };
};

const levelSignature = (level: LevelDefinition): string =>
  JSON.stringify({
    bridges: level.bridges,
    gridSize: level.gridSize,
    solutionPaths: level.solutionPaths?.map((path) => path.cells),
    walls: level.walls
  });

const GENERATED_LEVELS = buildLevelSet();

/**
 * Returns the shipped deterministic level set. The app, tests, and persistence
 * layer all read from the same frozen content source.
 */
export const generateLevels = (): GeneratedLevelSet => GENERATED_LEVELS;

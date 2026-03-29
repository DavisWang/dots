import type { CampaignSection, CampaignSource, GameSessionState, LevelDefinition } from './types';

export type LevelFamily = 'clean' | 'wall-led' | 'single-bridge' | 'multi-bridge';

export interface SolutionExportEntry {
  bridges: number;
  campaignSection: CampaignSection;
  campaignSource: CampaignSource;
  difficultyScore: number;
  family: LevelFamily;
  fileName: string;
  gridSize: number;
  id: string;
  name: string;
  pairCount: number;
  walls: number;
}

/**
 * Solution export reuses the real runtime board with a fully completed session.
 * That keeps screenshot review aligned with the exact geometry the player sees.
 */
export const createSolvedSession = (level: LevelDefinition): GameSessionState => ({
  completedPaths: Object.fromEntries((level.solutionPaths ?? []).map((path) => [path.pairId, path.cells])),
  dragPath: null,
  dragColor: null,
  lastResolvedConflicts: []
});

export const inferLevelFamily = (level: LevelDefinition): LevelFamily => {
  if (level.bridges.length === 2) {
    return 'multi-bridge';
  }

  if (level.bridges.length === 1) {
    return 'single-bridge';
  }

  return level.walls.length > 0 ? 'wall-led' : 'clean';
};

export const buildSolutionExportEntries = (levels: LevelDefinition[]): SolutionExportEntry[] =>
  levels.map((level, index, array) => {
    const digits = Math.max(2, String(array.length).length);
    return {
      id: level.id,
      name: level.name,
      family: inferLevelFamily(level),
      campaignSection: level.campaignSection ?? 'main',
      campaignSource: level.campaignSource ?? 'generated',
      gridSize: level.gridSize,
      pairCount: level.pairs.length,
      bridges: level.bridges.length,
      walls: level.walls.length,
      difficultyScore: level.difficultyScore,
      fileName: `level-${String(index + 1).padStart(digits, '0')}.png`
    };
  });

export const buildSolutionIndexMarkdown = (entries: SolutionExportEntry[]): string => {
  const lines = [
    '# Level Solutions',
    '',
    '| Level | Section | Source | Family | Grid | Pairs | Bridges | Walls | Difficulty | Screenshot |',
    '|---|---|---|---|---:|---:|---:|---:|---:|---|'
  ];

  entries.forEach((entry) => {
    lines.push(
      `| ${entry.name} | ${entry.campaignSection} | ${entry.campaignSource} | ${entry.family} | ${entry.gridSize} | ${entry.pairCount} | ${entry.bridges} | ${entry.walls} | ${Math.round(
        entry.difficultyScore
      )} | [${entry.fileName}](./${entry.fileName}) |`
    );
  });

  return `${lines.join('\n')}\n`;
};

export const buildSolutionReviewCsv = (entries: SolutionExportEntry[]): string => {
  const rows = ['level_id,level_name,section,source,family,grid_size,pairs,bridges,walls,difficulty,interesting,notes'];
  entries.forEach((entry) => {
    rows.push(
      [
        entry.id,
        `"${entry.name}"`,
        entry.campaignSection,
        entry.campaignSource,
        entry.family,
        entry.gridSize,
        entry.pairCount,
        entry.bridges,
        entry.walls,
        Math.round(entry.difficultyScore),
        '',
        '""'
      ].join(',')
    );
  });
  return `${rows.join('\n')}\n`;
};

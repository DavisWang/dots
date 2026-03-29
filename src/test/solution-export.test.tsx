import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import App from '../App';
import { generateLevels } from '../game/levels';
import {
  buildSolutionExportEntries,
  buildSolutionIndexMarkdown,
  buildSolutionReviewCsv,
  createSolvedSession,
  inferLevelFamily
} from '../game/solution-export';

afterEach(() => {
  window.history.pushState({}, '', '/');
});

describe('solution export helpers', () => {
  test('builds deterministic review artifacts for every shipped level', () => {
    const levels = generateLevels().levels;
    const entries = buildSolutionExportEntries(levels);
    const markdown = buildSolutionIndexMarkdown(entries);
    const csv = buildSolutionReviewCsv(entries);

    expect(entries).toHaveLength(100);
    expect(entries[0].fileName).toBe('level-001.png');
    expect(entries[99].fileName).toBe('level-100.png');
    expect(markdown).toContain('| level 1 | tutorial | tutorial | clean | 3 | 2 | 0 | 0 |');
    expect(markdown).toContain('[level-100.png](./level-100.png)');
    expect(csv).toContain('level_id,level_name,section,source,family,grid_size,pairs,bridges,walls,difficulty,interesting,notes');
    expect(csv).toContain('level-1,"level 1",tutorial,tutorial,clean,3,2,0,0');
  });

  test('builds a solved session from shipped solution paths', () => {
    const level = generateLevels().levels[0];
    const session = createSolvedSession(level);

    expect(Object.keys(session.completedPaths)).toHaveLength(level.pairs.length);
    expect(session.dragPath).toBeNull();
    expect(session.dragColor).toBeNull();
  });

  test('infers families from runtime-visible constructs', () => {
    const levels = generateLevels().levels;

    expect(inferLevelFamily(levels[0])).toBe('clean');
    expect(inferLevelFamily(levels[4])).toBe('wall-led');
    expect(inferLevelFamily(levels[7])).toBe('single-bridge');
    expect(levels.slice(35).some((level) => inferLevelFamily(level) === 'multi-bridge')).toBe(true);
  });
});

describe('solution export app mode', () => {
  test('renders the solved board without the normal shell when solution mode is requested', async () => {
    window.history.pushState({}, '', '/?solution=level-1');
    render(<App />);

    expect(await screen.findByTestId('solution-export')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /level 1 board/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /start game/i })).not.toBeInTheDocument();
  });
});

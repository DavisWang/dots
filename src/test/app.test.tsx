import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'vitest';
import App from '../App';
import { generateLevels } from '../game/levels';

beforeEach(() => {
  window.localStorage.clear();
});

describe('app flow', () => {
  test('starts the next unbeaten level from the title screen', async () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /start game/i }));

    expect(await screen.findByRole('img', { name: /level 1 board/i })).toBeInTheDocument();
  });

  test('locks later levels until prior progress is saved', async () => {
    window.localStorage.setItem(
      'dots-progress-v1',
      JSON.stringify({
        unlockedLevel: 74,
        completedLevelIds: ['level-1'],
        lastPlayedLevelId: 'level-75',
        settings: { audioEnabled: true, musicEnabled: false }
      })
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /level select/i }));

    expect(screen.getAllByRole('button', { name: /level \d+/i })).toHaveLength(100);
    expect(screen.getByRole('button', { name: /^level 75$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^level 76 locked$/i })).toBeDisabled();
    expect(screen.getAllByLabelText(/locked/i).length).toBeGreaterThan(0);
  });

  test('level select keeps a scrollable list and a reachable main menu action', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /level select/i }));

    expect(screen.getByTestId('level-list-shell')).toBeInTheDocument();
    const levelList = screen.getByTestId('level-list');
    expect(levelList).toBeInTheDocument();
    expect(levelList).toHaveClass('level-list');
    expect(screen.getByRole('button', { name: /main menu/i })).toBeInTheDocument();
  });

  test('reset clears current path progress without leaving the level', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start game/i }));

    const startCell = await screen.findByTestId('cell-0-0');
    const nextCell = screen.getByTestId('cell-1-0');

    fireEvent.pointerDown(startCell);
    fireEvent.pointerEnter(nextCell);
    fireEvent.click(screen.getByRole('button', { name: /reset/i }));

    expect(screen.getByRole('img', { name: /level 1 board/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /main menu/i })).toBeInTheDocument();
  });

  test('game screen reserves space below the board for reset and main menu', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start game/i }));

    const gameScreen = await screen.findByTestId('game-screen');
    expect(gameScreen).toHaveStyle('--game-actions-reserve: 136px');
    expect(gameScreen).toHaveStyle('--game-board-clearance: 10px');
    expect(screen.getByTestId('board-shell')).toBeInTheDocument();
    expect(screen.getByTestId('game-actions')).toBeInTheDocument();
  });

  test('main menu round trip preserves saved progress', async () => {
    window.localStorage.setItem(
      'dots-progress-v1',
      JSON.stringify({
        unlockedLevel: 2,
        completedLevelIds: ['level-1', 'level-2'],
        lastPlayedLevelId: 'level-3',
        settings: { audioEnabled: false, musicEnabled: false }
      })
    );

    const { unmount } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start game/i }));
    fireEvent.click(screen.getByRole('button', { name: /main menu/i }));

    expect(screen.getByRole('button', { name: /start game/i })).toBeInTheDocument();

    unmount();
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /level select/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^level 3$/i })).toBeEnabled();
    });
  });

  test('completing a level auto-advances to the next level', async () => {
    const level = generateLevels().levels[49];
    window.localStorage.setItem(
      'dots-progress-v1',
      JSON.stringify({
        unlockedLevel: 49,
        completedLevelIds: Array.from({ length: 49 }, (_, index) => `level-${index + 1}`),
        lastPlayedLevelId: 'level-50',
        settings: { audioEnabled: true, musicEnabled: false }
      })
    );

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start game/i }));

    for (const path of level.solutionPaths ?? []) {
      const [start, ...rest] = path.cells;
      fireEvent.pointerDown(await screen.findByTestId(`cell-${start.x}-${start.y}`));
      for (const point of rest) {
        fireEvent.pointerEnter(screen.getByTestId(`cell-${point.x}-${point.y}`));
      }
      fireEvent.pointerUp(window);
    }

    await waitFor(() => {
      expect(screen.getByRole('img', { name: /level 51 board/i })).toBeInTheDocument();
    });
  });
});

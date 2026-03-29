import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { AudioManager } from './game/audio';
import { generateLevels } from './game/levels';
import { createSolvedSession } from './game/solution-export';
import { checkWin, createSessionState, endDrag, resetSession, startDrag, validateMove } from './game/session';
import { loadProgress, saveProgress } from './game/storage';
import type { GameSessionState, LevelDefinition, Point, ProgressState } from './game/types';
import { Board } from './components/Board';

type Screen = 'title' | 'how-to' | 'level-select' | 'level';

const generated = generateLevels();
const gameScreenLayout: CSSProperties = {
  '--game-actions-reserve': '136px',
  '--game-board-clearance': '10px'
} as CSSProperties;

const findLevelIndex = (levels: LevelDefinition[], levelId: string | null): number =>
  levelId ? Math.max(levels.findIndex((level) => level.id === levelId), 0) : 0;

function SolutionExportScreen({ level }: { level: LevelDefinition }) {
  return (
    <main className="solution-export-screen" data-testid="solution-export">
      <div className="solution-export-frame">
        <Board
          level={level}
          session={createSolvedSession(level)}
          onCellPointerDown={() => {}}
          onCellPointerEnter={() => {}}
          onBoardPointerMove={() => {}}
          onBoardPointerUp={() => {}}
        />
      </div>
    </main>
  );
}

function App() {
  const levels = generated.levels;
  const solutionLevelId = new URLSearchParams(window.location.search).get('solution');
  if (solutionLevelId) {
    const solutionLevel = levels.find((level) => level.id === solutionLevelId);
    if (solutionLevel) {
      return <SolutionExportScreen level={solutionLevel} />;
    }
  }

  const [screen, setScreen] = useState<Screen>('title');
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [currentLevelIndex, setCurrentLevelIndex] = useState<number>(() =>
    findLevelIndex(levels, loadProgress().lastPlayedLevelId)
  );
  const [session, setSession] = useState<GameSessionState>(() => createSessionState());
  const audioRef = useRef(new AudioManager());
  const sessionRef = useRef(session);
  const advanceTimerRef = useRef<number | null>(null);

  const currentLevel = levels[currentLevelIndex];

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    audioRef.current.setEnabled(progress.settings.audioEnabled);
    saveProgress(progress);
  }, [progress]);

  useEffect(
    () => () => {
      if (advanceTimerRef.current !== null) {
        window.clearTimeout(advanceTimerRef.current);
      }
    },
    []
  );

  useEffect(() => {
    const handlePointerUp = () => {
      setSession((previous) => {
        const next = endDrag(previous);
        sessionRef.current = next;
        return next;
      });
    };

    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  const unlockedCount = useMemo(() => progress.unlockedLevel + 1, [progress.unlockedLevel]);

  const openLevel = (index: number) => {
    const nextSession = createSessionState();
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
    setCurrentLevelIndex(index);
    setSession(nextSession);
    sessionRef.current = nextSession;
    setScreen('level');
    setProgress((previous) => ({
      ...previous,
      lastPlayedLevelId: levels[index].id
    }));
  };

  const openNextBeatenLevel = () => {
    const index = Math.min(progress.unlockedLevel, levels.length - 1);
    openLevel(index);
  };

  const finishLevel = (level: LevelDefinition) => {
    const levelIndex = levels.findIndex((candidate) => candidate.id === level.id);
    const nextLevelIndex = Math.min(levelIndex + 1, levels.length - 1);
    setProgress((previous) => {
      const completedLevelIds = Array.from(new Set([...previous.completedLevelIds, level.id]));
      return {
        ...previous,
        completedLevelIds,
        unlockedLevel: Math.min(Math.max(previous.unlockedLevel, levelIndex + 1), levels.length - 1),
        lastPlayedLevelId: level.id
      };
    });

    if (levelIndex < levels.length - 1) {
      advanceTimerRef.current = window.setTimeout(() => {
        openLevel(nextLevelIndex);
      }, 220);
    }
  };

  const handleStart = (point: Point) => {
    if (screen !== 'level' || !currentLevel) {
      return;
    }

    const result = startDrag(currentLevel, sessionRef.current, point);
    if (result.status === 'ok') {
      setSession(result.session);
      sessionRef.current = result.session;
      audioRef.current.play('drag');
    }
  };

  const handleEnter = (point: Point) => {
    const currentSession = sessionRef.current;
    if (screen !== 'level' || !currentLevel || !currentSession.dragPath || !currentSession.dragColor) {
      return;
    }

    const result = validateMove(currentLevel, currentSession, point);
    if (result.status === 'invalid') {
      return;
    }

    setSession(result.session);
    sessionRef.current = result.session;
    if (result.status === 'complete') {
      audioRef.current.play('connect');
      const win = checkWin(currentLevel, result.session);
      if (win.won) {
        finishLevel(currentLevel);
      }
    }
  };

  const handleBoardPointerUp = () => {
    setSession((previous) => {
      const next = endDrag(previous);
      sessionRef.current = next;
      return next;
    });
  };

  const handleReset = () => {
    const nextSession = resetSession();
    setSession(nextSession);
    sessionRef.current = nextSession;
  };

  return (
    <main className="app-shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />

      {screen === 'title' && (
        <section className="screen hero-screen">
          <div className="hero-card">
            <h1>Dots</h1>

            <div className="button-stack">
              <button type="button" className="primary-button" onClick={openNextBeatenLevel}>
                start game
              </button>
              <button type="button" className="secondary-button" onClick={() => setScreen('how-to')}>
                how to play
              </button>
              <button type="button" className="secondary-button" onClick={() => setScreen('level-select')}>
                level select
              </button>
            </div>

            <footer>by Pwner Studios</footer>
          </div>
        </section>
      )}

      {screen === 'how-to' && (
        <section className="screen hero-screen">
          <div className="hero-card how-to-card" data-testid="how-to-screen">
            <h2>How To Play</h2>
            <p>Connect matching dots.</p>
            <p>Fill every open cell.</p>
            <p>Bridges let paths cross.</p>

            <div className="bottom-actions single-row">
              <button type="button" className="ghost-button" onClick={() => setScreen('title')}>
                main menu
              </button>
            </div>
          </div>
        </section>
      )}

      {screen === 'level-select' && (
        <section className="screen list-screen">
          <div className="level-list-shell" data-testid="level-list-shell">
            <div className="level-list" data-testid="level-list" aria-label="level list">
              {levels.map((level, index) => {
                const locked = index >= unlockedCount;
                return (
                  <button
                    type="button"
                    key={level.id}
                    className={`level-row ${locked ? 'locked' : ''}`}
                    aria-label={locked ? `${level.name} locked` : level.name}
                    disabled={locked}
                    onClick={() => openLevel(index)}
                  >
                    <span>{level.name}</span>
                    <span
                      className="level-status"
                      role={locked ? 'img' : undefined}
                      aria-label={locked ? 'locked' : undefined}
                      aria-hidden={locked ? undefined : 'true'}
                    >
                      {locked ? '🔒' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bottom-actions single-row">
            <button type="button" className="ghost-button" onClick={() => setScreen('title')}>
              main menu
            </button>
          </div>
        </section>
      )}

      {screen === 'level' && currentLevel && (
        <section className="screen game-screen" data-testid="game-screen" style={gameScreenLayout}>
          <div className="game-board-panel" data-testid="game-board-panel">
            {currentLevel.tutorialLabel && (
              <p className="tutorial-label" data-testid="tutorial-label">
                {currentLevel.tutorialLabel}
              </p>
            )}

            <Board
              level={currentLevel}
              session={session}
              onCellPointerDown={handleStart}
              onCellPointerEnter={handleEnter}
              onBoardPointerMove={handleEnter}
              onBoardPointerUp={handleBoardPointerUp}
            />
          </div>

          <div className="bottom-actions" data-testid="game-actions">
            <button type="button" className="secondary-button" onClick={handleReset}>
              Reset
            </button>
            <button type="button" className="ghost-button" onClick={() => setScreen('title')}>
              Main menu
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

export default App;

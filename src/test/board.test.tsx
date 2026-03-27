import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Board, ENDPOINT_RADIUS, PATH_STROKE_WIDTH, pointFromClientPosition } from '../components/Board';
import type { GameSessionState, LevelDefinition } from '../game/types';

const adjacentLevel: LevelDefinition = {
  id: 'adjacent',
  name: 'adjacent',
  gridSize: 2,
  difficultyScore: 0,
  seed: 'adjacent',
  walls: [],
  bridges: [],
  pairs: [
    {
      id: 'red',
      color: '#ff6b6b',
      start: { x: 0, y: 0 },
      end: { x: 1, y: 0 }
    }
  ]
};

const emptySession: GameSessionState = {
  completedPaths: {},
  dragPath: null,
  dragColor: null,
  lastResolvedConflicts: []
};

describe('board rendering', () => {
  test('renders directly adjacent completed paths with geometry that reaches the dots', () => {
    const session: GameSessionState = {
      ...emptySession,
      completedPaths: {
        red: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ]
      }
    };

    const { container } = render(
      <Board
        level={adjacentLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    const path = container.querySelector('.completed-path');
    const endpoint = container.querySelector('.endpoint');
    expect(path).not.toBeNull();
    expect(endpoint).not.toBeNull();
    expect(path?.getAttribute('points')?.trim().split(/\s+/)).toHaveLength(2);
    expect(path?.getAttribute('stroke-width')).toBe(String(PATH_STROKE_WIDTH));
    expect(endpoint?.getAttribute('r')).toBe(String(ENDPOINT_RADIUS));
    expect(ENDPOINT_RADIUS * 2).toBeGreaterThan(PATH_STROKE_WIDTH);
  });

  test('renders active paths with the same stroke geometry as completed paths', () => {
    const session: GameSessionState = {
      ...emptySession,
      dragColor: 'red',
      dragPath: [
        { x: 0, y: 0 },
        { x: 1, y: 0 }
      ]
    };

    const { container } = render(
      <Board
        level={adjacentLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    const activePath = container.querySelector('.active-path');
    const activeIndicator = container.querySelector('.active-endpoint-indicator');
    expect(activePath).not.toBeNull();
    expect(activeIndicator).not.toBeNull();
    expect(activePath?.getAttribute('stroke-width')).toBe(String(PATH_STROKE_WIDTH));
  });

  test('maps client coordinates into board grid cells without relying on pointerenter', () => {
    const point = pointFromClientPosition(
      176,
      276,
      {
      x: 0,
      y: 0,
      width: 552,
      height: 552,
      top: 0,
      right: 552,
      bottom: 552,
      left: 0,
      toJSON: () => ({})
    } as DOMRect,
      552,
      5
    );

    expect(point).toEqual({ x: 1, y: 2 });
  });

  test('does not render endpoint halos that visually break connections', () => {
    const session: GameSessionState = {
      ...emptySession,
      completedPaths: {
        red: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ]
      }
    };

    const { container } = render(
      <Board
        level={adjacentLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    expect(container.querySelector('.endpoint-halo')).toBeNull();
  });

  test('uses a single solid endpoint and a separate shimmer underlay', () => {
    const session: GameSessionState = {
      ...emptySession,
      completedPaths: {
        red: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ]
      }
    };

    const { container } = render(
      <Board
        level={adjacentLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    const path = container.querySelector('.completed-path');
    const glow = container.querySelector('.path-glow');
    const aura = container.querySelector('.completed-path-aura');
    expect(container.querySelector('.endpoint-core')).toBeNull();
    expect(path?.getAttribute('filter')).toBeNull();
    expect(glow?.getAttribute('filter')).toBe('url(#pathGlow)');
    expect(aura).not.toBeNull();
    expect(container.querySelectorAll('.completed-endpoint-glow')).toHaveLength(2);
  });

  test('renders endpoints after the path so dots stay crisp', () => {
    const session: GameSessionState = {
      ...emptySession,
      completedPaths: {
        red: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ]
      }
    };

    const { container } = render(
      <Board
        level={adjacentLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    const endpoint = container.querySelector('.endpoint');
    const path = container.querySelector('.completed-path');

    expect(endpoint).not.toBeNull();
    expect(path).not.toBeNull();

    const endpointNode = endpoint as Node;
    const pathNode = path as Node;
    expect(pathNode.compareDocumentPosition(endpointNode) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  });

  test('renders bridge structure that reads as a bridge without any paths', () => {
    const bridgeLevel: LevelDefinition = {
      ...adjacentLevel,
      gridSize: 3,
      bridges: [{ x: 1, y: 1, orientation: 'horizontal' }]
    };

    const { container } = render(
      <Board
        level={bridgeLevel}
        session={emptySession}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    expect(container.querySelector('.bridge-stone')).not.toBeNull();
    expect(container.querySelector('.bridge-opening')).not.toBeNull();
    expect(container.querySelector('.bridge-deck')).not.toBeNull();
    expect(container.querySelectorAll('.bridge-plank')).toHaveLength(4);
    expect(container.querySelectorAll('.bridge-rail')).toHaveLength(2);
  });

  test('renders both bridge crossing layers when two paths use the bridge', () => {
    const bridgeLevel: LevelDefinition = {
      id: 'bridge-cross',
      name: 'bridge-cross',
      gridSize: 3,
      difficultyScore: 0,
      seed: 'bridge-cross',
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

    const session: GameSessionState = {
      ...emptySession,
      completedPaths: {
        red: [
          { x: 0, y: 1 },
          { x: 1, y: 1 },
          { x: 2, y: 1 }
        ],
        blue: [
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 1, y: 2 }
        ]
      }
    };

    const { container } = render(
      <Board
        level={bridgeLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    const underpass = container.querySelector('.bridge-underpass');
    const overpass = container.querySelector('.bridge-overpass');
    expect(underpass).not.toBeNull();
    expect(overpass).not.toBeNull();
    expect(underpass?.getAttribute('stroke-width')).toBe(String(PATH_STROKE_WIDTH));
    expect(overpass?.getAttribute('stroke-width')).toBe(String(PATH_STROKE_WIDTH));
  });

  test('renders shimmer layers for bridge crossings so glow survives the bridge artwork', () => {
    const bridgeLevel: LevelDefinition = {
      id: 'bridge-glow',
      name: 'bridge-glow',
      gridSize: 3,
      difficultyScore: 0,
      seed: 'bridge-glow',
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

    const session: GameSessionState = {
      ...emptySession,
      completedPaths: {
        red: [
          { x: 0, y: 1 },
          { x: 1, y: 1 },
          { x: 2, y: 1 }
        ],
        blue: [
          { x: 1, y: 0 },
          { x: 1, y: 1 },
          { x: 1, y: 2 }
        ]
      }
    };

    const { container } = render(
      <Board
        level={bridgeLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    const underpassGlow = container.querySelector('.bridge-underpass-glow');
    const overpassGlow = container.querySelector('.bridge-overpass-glow');

    expect(underpassGlow).not.toBeNull();
    expect(overpassGlow).not.toBeNull();
    expect(underpassGlow?.getAttribute('filter')).toBe('url(#pathGlow)');
    expect(overpassGlow?.getAttribute('filter')).toBe('url(#pathGlow)');
    expect(container.querySelector('.bridge-underpass-aura')).not.toBeNull();
    expect(container.querySelector('.bridge-overpass-aura')).not.toBeNull();
  });

  test('does not render glow for an unfinished active path', () => {
    const session: GameSessionState = {
      ...emptySession,
      dragColor: 'red',
      dragPath: [
        { x: 0, y: 0 },
        { x: 1, y: 0 }
      ]
    };

    const { container } = render(
      <Board
        level={adjacentLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    expect(container.querySelector('.path-glow')).toBeNull();
    expect(container.querySelector('.completed-endpoint-glow')).toBeNull();
    expect(container.querySelector('.completed-path-aura')).toBeNull();
  });

  test('does not render bridge glow for an unfinished active bridge crossing', () => {
    const bridgeLevel: LevelDefinition = {
      id: 'active-bridge-glow',
      name: 'active-bridge-glow',
      gridSize: 3,
      difficultyScore: 0,
      seed: 'active-bridge-glow',
      walls: [],
      bridges: [{ x: 1, y: 1, orientation: 'horizontal' }],
      pairs: [
        {
          id: 'red',
          color: '#ff6b6b',
          start: { x: 0, y: 1 },
          end: { x: 2, y: 1 }
        }
      ]
    };

    const session: GameSessionState = {
      ...emptySession,
      dragColor: 'red',
      dragPath: [
        { x: 0, y: 1 },
        { x: 1, y: 1 },
        { x: 2, y: 1 }
      ]
    };

    const { container } = render(
      <Board
        level={bridgeLevel}
        session={session}
        onCellPointerDown={() => {}}
        onCellPointerEnter={() => {}}
        onBoardPointerMove={() => {}}
        onBoardPointerUp={() => {}}
      />
    );

    expect(container.querySelector('.bridge-overpass')).not.toBeNull();
    expect(container.querySelector('.bridge-overpass-glow')).toBeNull();
    expect(container.querySelector('.bridge-underpass-glow')).toBeNull();
    expect(container.querySelector('.bridge-overpass-aura')).toBeNull();
    expect(container.querySelector('.bridge-underpass-aura')).toBeNull();
  });
});

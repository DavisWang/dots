import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { GameSessionState, LevelDefinition, Point } from '../game/types';
import { axisBetween, pointKey, pointsEqual } from '../game/utils';

interface BoardProps {
  level: LevelDefinition;
  session: GameSessionState;
  onCellPointerDown: (point: Point) => void;
  onCellPointerEnter: (point: Point) => void;
  onBoardPointerMove: (point: Point) => void;
  onBoardPointerUp: () => void;
}

interface RenderPath {
  cells: Point[];
  color: string;
  id: string;
  state: 'active' | 'completed';
}

const CELL_SIZE = 100;
const PADDING = 26;
export const PATH_STROKE_WIDTH = 18;
export const ENDPOINT_RADIUS = 18;
const COMPLETED_ENDPOINT_GLOW_RADIUS = ENDPOINT_RADIUS + 9;
const BRIDGE_GLOW_STROKE_WIDTH = PATH_STROKE_WIDTH + 14;
const BRIDGE_AURA_STROKE_WIDTH = PATH_STROKE_WIDTH + 8;

const toPixel = (value: number): number => PADDING + CELL_SIZE * value + CELL_SIZE / 2;

const polylinePoints = (cells: Point[]): string =>
  cells.map((cell) => `${toPixel(cell.x)},${toPixel(cell.y)}`).join(' ');

const cellRect = (point: Point) => ({
  x: PADDING + point.x * CELL_SIZE,
  y: PADDING + point.y * CELL_SIZE,
  width: CELL_SIZE,
  height: CELL_SIZE
});

const pathSegmentsForBridge = (cells: Point[], bridgePoint: Point): { horizontal?: string; vertical?: string } => {
  const bridgeIndex = cells.findIndex((cell) => pointsEqual(cell, bridgePoint));
  if (bridgeIndex <= 0 || bridgeIndex >= cells.length - 1) {
    return {};
  }

  const previous = cells[bridgeIndex - 1];
  const current = cells[bridgeIndex];
  const next = cells[bridgeIndex + 1];
  const axis = axisBetween(previous, current);
  const line = `${toPixel(previous.x)},${toPixel(previous.y)} ${toPixel(current.x)},${toPixel(current.y)} ${toPixel(next.x)},${toPixel(next.y)}`;

  return axis === 'horizontal' ? { horizontal: line } : { vertical: line };
};

const bridgeOpeningPath = (
  centerX: number,
  centerY: number,
  orientation: 'horizontal' | 'vertical',
  padding = 0
): string =>
  orientation === 'horizontal'
    ? `M ${centerX - (13 + padding)} ${centerY - (24 + padding)}
       L ${centerX - (13 + padding)} ${centerY + (24 + padding)}
       Q ${centerX} ${centerY + (33 + padding)} ${centerX + (13 + padding)} ${centerY + (24 + padding)}
       L ${centerX + (13 + padding)} ${centerY - (24 + padding)}
       Z`
    : `M ${centerX - (24 + padding)} ${centerY - (13 + padding)}
       L ${centerX + (24 + padding)} ${centerY - (13 + padding)}
       Q ${centerX + (33 + padding)} ${centerY} ${centerX + (24 + padding)} ${centerY + (13 + padding)}
       L ${centerX - (24 + padding)} ${centerY + (13 + padding)}
       Z`;

const bridgeDeckRect = (centerX: number, centerY: number, orientation: 'horizontal' | 'vertical') =>
  orientation === 'horizontal'
    ? { x: centerX - 34, y: centerY - 13, width: 68, height: 26, rx: 13 }
    : { x: centerX - 13, y: centerY - 34, width: 26, height: 68, rx: 13 };

const bridgePlankSegments = (centerX: number, centerY: number, orientation: 'horizontal' | 'vertical'): string[] =>
  orientation === 'horizontal'
    ? [-20, -8, 4, 16].map(
        (offset) => `M ${centerX + offset} ${centerY - 10} L ${centerX + offset} ${centerY + 10}`
      )
    : [-20, -8, 4, 16].map(
        (offset) => `M ${centerX - 10} ${centerY + offset} L ${centerX + 10} ${centerY + offset}`
      );

const bridgeRailSegments = (centerX: number, centerY: number, orientation: 'horizontal' | 'vertical'): string[] =>
  orientation === 'horizontal'
    ? [
        `M ${centerX - 28} ${centerY - 15} L ${centerX + 28} ${centerY - 15}`,
        `M ${centerX - 28} ${centerY + 15} L ${centerX + 28} ${centerY + 15}`
      ]
    : [
        `M ${centerX - 15} ${centerY - 28} L ${centerX - 15} ${centerY + 28}`,
        `M ${centerX + 15} ${centerY - 28} L ${centerX + 15} ${centerY + 28}`
      ];

export const pointFromClientPosition = (
  clientX: number,
  clientY: number,
  rect: DOMRect | DOMRectReadOnly,
  boardSize: number,
  gridSize: number
): Point | null => {
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }

  const scaleX = boardSize / rect.width;
  const scaleY = boardSize / rect.height;
  const svgX = (clientX - rect.left) * scaleX;
  const svgY = (clientY - rect.top) * scaleY;
  const x = Math.floor((svgX - PADDING) / CELL_SIZE);
  const y = Math.floor((svgY - PADDING) / CELL_SIZE);

  if (x < 0 || y < 0 || x >= gridSize || y >= gridSize) {
    return null;
  }

  return { x, y };
};

export function Board({
  level,
  session,
  onCellPointerDown,
  onCellPointerEnter,
  onBoardPointerMove,
  onBoardPointerUp
}: BoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const boardSize = level.gridSize * CELL_SIZE + PADDING * 2;
  const completed: RenderPath[] = Object.entries(session.completedPaths)
    .map(([pairId, cells]) => {
      const pair = level.pairs.find((candidate) => candidate.id === pairId);
      if (!pair) {
        return null;
      }

      return {
        id: pair.id,
        color: pair.color,
        cells,
        state: 'completed'
      };
    })
    .filter((path): path is RenderPath => path !== null);
  const activePair = session.dragColor ? level.pairs.find((pair) => pair.id === session.dragColor) : undefined;
  const completedPairIds = new Set(Object.keys(session.completedPaths));
  const renderPaths = [
    ...completed,
    ...(session.dragPath && activePair
      ? [
          {
            id: activePair.id,
            color: activePair.color,
            cells: session.dragPath,
            state: 'active' as const
          }
        ]
      : [])
  ];

  const bridgeLayers = level.bridges.map((bridge) => {
    const layers = renderPaths.reduce(
      (accumulator, path) => {
        const segments = pathSegmentsForBridge(path.cells, bridge);
        if (segments.horizontal) {
          accumulator.horizontal = {
            state: path.state,
            stroke: path.color,
            points: segments.horizontal
          };
        }
        if (segments.vertical) {
          accumulator.vertical = {
            state: path.state,
            stroke: path.color,
            points: segments.vertical
          };
        }
        return accumulator;
      },
      {} as {
        horizontal?: { state: 'active' | 'completed'; stroke: string; points: string };
        vertical?: { state: 'active' | 'completed'; stroke: string; points: string };
      }
    );

    return {
      bridge,
      layers
    };
  });

  useEffect(() => {
    const handleWindowPointerMove = (event: PointerEvent) => {
      if (activePointerIdRef.current !== event.pointerId || !svgRef.current) {
        return;
      }

      const point = pointFromClientPosition(
        event.clientX,
        event.clientY,
        svgRef.current.getBoundingClientRect(),
        boardSize,
        level.gridSize
      );

      if (point) {
        onBoardPointerMove(point);
      }
    };

    const clearActivePointer = (event: PointerEvent) => {
      if (activePointerIdRef.current === event.pointerId) {
        activePointerIdRef.current = null;
      }
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', clearActivePointer);
    window.addEventListener('pointercancel', clearActivePointer);

    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', clearActivePointer);
      window.removeEventListener('pointercancel', clearActivePointer);
    };
  }, [boardSize, level.gridSize, onBoardPointerMove]);

  const handleCellPointerDown = (point: Point, event: ReactPointerEvent<SVGElement>) => {
    activePointerIdRef.current = event.pointerId;
    if (svgRef.current && 'setPointerCapture' in svgRef.current) {
      try {
        svgRef.current.setPointerCapture(event.pointerId);
      } catch {
        // Safari can be inconsistent here; the window-level pointermove fallback still drives the drag path.
      }
    }

    onCellPointerDown(point);
  };

  return (
    <div className="board-shell" data-testid="board-shell" onPointerUp={onBoardPointerUp}>
      <svg
        ref={svgRef}
        className="board"
        data-testid="board-svg"
        viewBox={`0 0 ${boardSize} ${boardSize}`}
        role="img"
        aria-label={`${level.name} board`}
        onPointerMove={(event) => {
          const point = pointFromClientPosition(
            event.clientX,
            event.clientY,
            event.currentTarget.getBoundingClientRect(),
            boardSize,
            level.gridSize
          );
          if (point) {
            onBoardPointerMove(point);
          }
        }}
      >
        <defs>
          <filter id="pathGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="5" result="blur" />
          </filter>
        </defs>

        <rect x="0" y="0" width={boardSize} height={boardSize} rx="40" className="board-backdrop" />

        {Array.from({ length: level.gridSize * level.gridSize }, (_, index) => {
          const point = { x: index % level.gridSize, y: Math.floor(index / level.gridSize) };
          const rect = cellRect(point);
          return (
            <g key={pointKey(point)}>
              <rect
                {...rect}
                className="board-cell"
                data-testid={`cell-${point.x}-${point.y}`}
                onPointerDown={(event) => handleCellPointerDown(point, event)}
                onPointerEnter={() => onCellPointerEnter(point)}
              />
            </g>
          );
        })}

        {level.walls.map((wall) => {
          const rect = cellRect(wall);
          return (
            <g key={`wall-${pointKey(wall)}`}>
              <rect
                x={rect.x}
                y={rect.y}
                width={rect.width}
                height={rect.height}
                rx="0"
                className="wall-cell"
              />
            </g>
          );
        })}

        {completed.map(
          ({ id, color, cells }) => (
            // Keep the shimmer as a separate underlay so the visible stroke stays crisp.
            <polyline
              key={`path-glow-${id}`}
              points={polylinePoints(cells)}
              stroke={color}
              strokeWidth={PATH_STROKE_WIDTH + 10}
              className="path-glow"
              filter="url(#pathGlow)"
            />
          )
        )}

        {completed.map(
          ({ id, color, cells }) => (
            <polyline
              key={`path-${id}`}
              points={polylinePoints(cells)}
              stroke={color}
              strokeWidth={PATH_STROKE_WIDTH}
              className="completed-path"
            />
          )
        )}

        {completed.map(
          ({ id, color, cells }) => (
            <polyline
              key={`path-aura-${id}`}
              points={polylinePoints(cells)}
              stroke={color}
              strokeWidth={PATH_STROKE_WIDTH + 8}
              className="completed-path-aura"
            />
          )
        )}

        {session.dragPath && activePair && (
          <>
            <circle
              cx={toPixel(session.dragPath[0].x)}
              cy={toPixel(session.dragPath[0].y)}
              r={ENDPOINT_RADIUS + 6}
              fill={activePair.color}
              className="active-endpoint-indicator"
            />
            <polyline
              points={polylinePoints(session.dragPath)}
              stroke={activePair.color}
              strokeWidth={PATH_STROKE_WIDTH}
              className="active-path"
            />
          </>
        )}

        {bridgeLayers.map(({ bridge, layers }) => {
          const centerX = toPixel(bridge.x);
          const centerY = toPixel(bridge.y);
          const openingClipId = `bridge-opening-${bridge.x}-${bridge.y}`;
          const openingGlowClipId = `bridge-opening-glow-${bridge.x}-${bridge.y}`;
          const deckRect = bridgeDeckRect(centerX, centerY, bridge.orientation);
          const plankSegments = bridgePlankSegments(centerX, centerY, bridge.orientation);
          const railSegments = bridgeRailSegments(centerX, centerY, bridge.orientation);
          // The visual bridge direction determines which path appears on the deck.
          const underpassLayer = bridge.orientation === 'horizontal' ? layers.vertical : layers.horizontal;
          const overpassLayer = bridge.orientation === 'horizontal' ? layers.horizontal : layers.vertical;
          return (
            <g key={`bridge-${pointKey(bridge)}`}>
              <defs>
                <clipPath id={openingClipId}>
                  <path d={bridgeOpeningPath(centerX, centerY, bridge.orientation)} />
                </clipPath>
                <clipPath id={openingGlowClipId}>
                  <path d={bridgeOpeningPath(centerX, centerY, bridge.orientation, 6)} />
                </clipPath>
              </defs>

              <rect
                x={centerX - 28}
                y={centerY - 28}
                width="56"
                height="56"
                rx="18"
                className="bridge-stone"
              />
              <path d={bridgeOpeningPath(centerX, centerY, bridge.orientation)} className="bridge-opening" />
              {underpassLayer && (
                <>
                  {underpassLayer.state === 'completed' && (
                    <polyline
                      points={underpassLayer.points}
                      stroke={underpassLayer.stroke}
                      className="path-glow bridge-underpass-glow"
                      strokeWidth={BRIDGE_GLOW_STROKE_WIDTH}
                      filter="url(#pathGlow)"
                      clipPath={`url(#${openingGlowClipId})`}
                    />
                  )}
                  <polyline
                    points={underpassLayer.points}
                    stroke={underpassLayer.stroke}
                    className={underpassLayer.state === 'active' ? 'active-path bridge-underpass' : 'bridge-underpass'}
                    strokeWidth={PATH_STROKE_WIDTH}
                    clipPath={`url(#${openingClipId})`}
                  />
                  {underpassLayer.state === 'completed' && (
                    <polyline
                      points={underpassLayer.points}
                      stroke={underpassLayer.stroke}
                      className="completed-path-aura bridge-underpass-aura"
                      strokeWidth={BRIDGE_AURA_STROKE_WIDTH}
                      clipPath={`url(#${openingClipId})`}
                    />
                  )}
                </>
              )}
              {overpassLayer ? (
                <>
                  <rect {...deckRect} className="bridge-deck" />
                  {overpassLayer.state === 'completed' && (
                    <polyline
                      points={overpassLayer.points}
                      stroke={overpassLayer.stroke}
                      className="path-glow bridge-overpass-glow"
                      strokeWidth={BRIDGE_GLOW_STROKE_WIDTH}
                      filter="url(#pathGlow)"
                    />
                  )}
                  <polyline
                    points={overpassLayer.points}
                    stroke={overpassLayer.stroke}
                    className={overpassLayer.state === 'active' ? 'active-path bridge-overpass' : 'bridge-overpass'}
                    strokeWidth={PATH_STROKE_WIDTH}
                  />
                  {overpassLayer.state === 'completed' && (
                    <polyline
                      points={overpassLayer.points}
                      stroke={overpassLayer.stroke}
                      className="completed-path-aura bridge-overpass-aura"
                      strokeWidth={BRIDGE_AURA_STROKE_WIDTH}
                    />
                  )}
                </>
              ) : (
                <rect {...deckRect} className="bridge-deck" />
              )}
              {plankSegments.map((segment, index) => (
                <path key={`plank-${index}`} d={segment} className="bridge-plank" />
              ))}
              {railSegments.map((segment, index) => (
                <path key={`rail-${index}`} d={segment} className="bridge-rail" />
              ))}
            </g>
          );
        })}

        {level.pairs
          .filter((pair) => completedPairIds.has(pair.id))
          .flatMap((pair) =>
            [pair.start, pair.end].map((point, index) => (
              <circle
                key={`completed-endpoint-glow-${pair.id}-${index}`}
                cx={toPixel(point.x)}
                cy={toPixel(point.y)}
                r={COMPLETED_ENDPOINT_GLOW_RADIUS}
                fill={pair.color}
                className="completed-endpoint-glow"
                filter="url(#pathGlow)"
              />
            ))
          )}

        {level.pairs.map((pair) => (
          <g key={pair.id}>
            {[pair.start, pair.end].map((point, index) => (
              // Dots render after the paths so endpoints stay crisp without hiding short segments.
              <circle
                key={`${pair.id}-${index}`}
                cx={toPixel(point.x)}
                cy={toPixel(point.y)}
                r={ENDPOINT_RADIUS}
                fill={pair.color}
                className="endpoint"
                onPointerDown={(event) => handleCellPointerDown(point, event)}
                onPointerEnter={() => onCellPointerEnter(point)}
              />
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

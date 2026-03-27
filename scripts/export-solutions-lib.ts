import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Resvg } from '@resvg/resvg-js';
import { Board } from '../src/components/Board';
import { generateLevels } from '../src/game/levels';
import {
  buildSolutionExportEntries,
  buildSolutionIndexMarkdown,
  buildSolutionReviewCsv,
  createSolvedSession
} from '../src/game/solution-export';
import type { LevelDefinition } from '../src/game/types';

const ROOT = process.cwd();
const DEFAULT_OUTPUT_DIR = path.join(ROOT, 'levels-solutions');
const DEFAULT_STYLES_PATH = path.join(ROOT, 'src', 'styles.css');
const DEFAULT_PNG_WIDTH = 1400;

const SVG_EXPORT_STYLE_OVERRIDES = `
.board { display: block; }
.board-backdrop { fill: rgba(0, 0, 0, 0.86); stroke: rgba(248, 247, 241, 0.08); stroke-width: 2; }
.board-cell { fill: rgba(248, 247, 241, 0.015); stroke: rgba(248, 247, 241, 0.06); stroke-width: 2; }
.wall-cell { fill: rgba(248, 247, 241, 0.18); stroke: rgba(248, 247, 241, 0.08); stroke-width: 2; }
.completed-path,
.completed-path-aura,
.active-path,
.bridge-overpass,
.bridge-underpass { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.path-glow { fill: none; stroke-linecap: round; stroke-linejoin: round; opacity: 0.42; }
.completed-path { opacity: 1; }
.completed-path-aura { opacity: 0.18; }
.active-path { opacity: 1; }
.active-endpoint-indicator { opacity: 0.18; }
.bridge-stone { fill: rgba(44, 46, 52, 0.92); stroke: rgba(248, 247, 241, 0.1); stroke-width: 2; }
.bridge-opening { fill: rgba(3, 4, 6, 0.8); }
.bridge-underpass { opacity: 0.95; }
.bridge-deck { fill: rgba(78, 82, 91, 0.92); stroke: rgba(248, 247, 241, 0.08); stroke-width: 1.5; }
.bridge-plank { fill: none; stroke: rgba(248, 247, 241, 0.14); stroke-width: 2; stroke-linecap: round; }
.bridge-rail { fill: none; stroke: rgba(248, 247, 241, 0.65); stroke-width: 3; stroke-linecap: round; }
.endpoint { stroke: none; }
.completed-endpoint-glow { opacity: 0.22; }
`;

const extractSvgMarkup = (markup: string): string => {
  const start = markup.indexOf('<svg');
  const end = markup.lastIndexOf('</svg>');
  if (start === -1 || end === -1) {
    throw new Error('Board markup did not include an SVG root');
  }
  return markup.slice(start, end + '</svg>'.length);
};

const extractSquareViewBoxSize = (svgMarkup: string): number => {
  const match = svgMarkup.match(/viewBox="0 0 ([0-9.]+) ([0-9.]+)"/);
  if (!match) {
    throw new Error('Board SVG did not expose a numeric square viewBox');
  }

  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!Number.isFinite(width) || width <= 0 || width !== height) {
    throw new Error('Board SVG exported a non-square or invalid viewBox');
  }

  return width;
};

const inlineSvgStyles = (svgMarkup: string, css: string, size: number): string => {
  const style = `<style>${css}\n${SVG_EXPORT_STYLE_OVERRIDES}\nsvg.board { width: ${size}px; height: ${size}px; max-width: none; max-height: none; }</style>`;
  return svgMarkup.replace(
    /<svg\b([^>]*)>/,
    `<svg xmlns="http://www.w3.org/2000/svg"$1 width="${size}" height="${size}">${style}`
  );
};

/**
 * Reuse the real board component and solved runtime state, then rasterize the
 * resulting SVG directly. This avoids browser-timing failures while keeping the
 * review images aligned with the shipped geometry.
 */
export const renderSolvedLevelPng = (level: LevelDefinition, css: string, pngWidth = DEFAULT_PNG_WIDTH): Buffer => {
  const boardMarkup = renderToStaticMarkup(
    React.createElement(Board, {
      level,
      session: createSolvedSession(level),
      onCellPointerDown: () => {},
      onCellPointerEnter: () => {},
      onBoardPointerMove: () => {},
      onBoardPointerUp: () => {}
    })
  );
  const svgMarkup = extractSvgMarkup(boardMarkup);
  const size = extractSquareViewBoxSize(svgMarkup);
  const standaloneSvg = inlineSvgStyles(svgMarkup, css, size);
  const resvg = new Resvg(standaloneSvg, {
    fitTo: {
      mode: 'width',
      value: pngWidth
    }
  });

  return resvg.render().asPng();
};

export interface ExportSolutionsOptions {
  cssPath?: string;
  levels?: LevelDefinition[];
  outputDir?: string;
  pngWidth?: number;
}

export const exportSolutions = async ({
  cssPath = DEFAULT_STYLES_PATH,
  levels = generateLevels().levels,
  outputDir = DEFAULT_OUTPUT_DIR,
  pngWidth = DEFAULT_PNG_WIDTH
}: ExportSolutionsOptions = {}) => {
  const css = await readFile(cssPath, 'utf8');
  const entries = buildSolutionExportEntries(levels);

  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });

  await Promise.all(
    levels.map((level, index) =>
      writeFile(path.join(outputDir, entries[index].fileName), renderSolvedLevelPng(level, css, pngWidth))
    )
  );

  await writeFile(path.join(outputDir, 'index.md'), buildSolutionIndexMarkdown(entries), 'utf8');
  await writeFile(path.join(outputDir, 'review.csv'), buildSolutionReviewCsv(entries), 'utf8');
};

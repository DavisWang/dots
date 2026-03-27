// @vitest-environment node

import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { afterEach, describe, expect, test } from 'vitest';
import { exportSolutions } from '../../scripts/export-solutions-lib';
import { generateLevels } from '../game/levels';

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(tempDirs.map((directory) => rm(directory, { recursive: true, force: true })));
  tempDirs.length = 0;
});

describe('solution export script', () => {
  test('writes non-blank PNG artifacts plus index files', async () => {
    const outputDir = await mkdtemp(path.join(os.tmpdir(), 'dots-solution-export-test-'));
    tempDirs.push(outputDir);

    await exportSolutions({
      levels: [generateLevels().levels[0]],
      outputDir,
      pngWidth: 480
    });

    const files = await readdir(outputDir);
    expect(files).toContain('level-01.png');
    expect(files).toContain('index.md');
    expect(files).toContain('review.csv');

    const png = PNG.sync.read(await readFile(path.join(outputDir, 'level-01.png')));
    let nonWhitePixelCount = 0;

    for (let index = 0; index < png.data.length; index += 4) {
      const red = png.data[index];
      const green = png.data[index + 1];
      const blue = png.data[index + 2];
      const alpha = png.data[index + 3];

      if (alpha !== 0 && !(red === 255 && green === 255 && blue === 255)) {
        nonWhitePixelCount += 1;
      }
    }

    expect(nonWhitePixelCount).toBeGreaterThan(1000);
  });
});

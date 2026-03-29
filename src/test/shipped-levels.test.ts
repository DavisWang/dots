import { describe, expect, test } from 'vitest';
import { generateLevels as generateDynamicLevels } from '../game/level-generator';
import { generateLevels as generateShippedLevels } from '../game/levels';

describe('shipped levels artifact', () => {
  test('matches the deterministic generator output', () => {
    expect(generateShippedLevels()).toEqual(generateDynamicLevels());
  });
});

import { SHIPPED_LEVEL_SET } from './shipped-levels';
import type { GeneratedLevelSet } from './types';

/**
 * App-facing level access is intentionally static. The shipped campaign is
 * precomputed so the title screen does not block on generator search work.
 */
export const generateLevels = (): GeneratedLevelSet => SHIPPED_LEVEL_SET;

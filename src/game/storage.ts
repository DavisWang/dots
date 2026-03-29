import type { ProgressState } from './types';

const STORAGE_KEY = 'dots-progress-v2';
const LEGACY_STORAGE_KEY = 'dots-progress-v1';

/**
 * Progress stays browser-local for v1. The storage shape intentionally mirrors
 * the runtime progress contract so reloads and deployments keep the same unlock state.
 */
export const defaultProgressState = (): ProgressState => ({
  unlockedLevel: 0,
  completedLevelIds: [],
  lastPlayedLevelId: null,
  settings: {
    audioEnabled: true,
    musicEnabled: false
  }
});

export const loadProgress = (): ProgressState => {
  if (typeof window === 'undefined') {
    return defaultProgressState();
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProgressState;
      return {
        ...defaultProgressState(),
        ...parsed,
        settings: {
          ...defaultProgressState().settings,
          ...parsed.settings
        }
      };
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) {
      return defaultProgressState();
    }

    const legacyParsed = JSON.parse(legacyRaw) as Partial<ProgressState>;
    return {
      ...defaultProgressState(),
      settings: {
        ...defaultProgressState().settings,
        ...legacyParsed.settings
      }
    };
  } catch {
    return defaultProgressState();
  }
};

export const saveProgress = (progress: ProgressState): void => {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
};

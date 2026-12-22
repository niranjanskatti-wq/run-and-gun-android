export type DifficultyMode = 'NORMAL' | 'HARD';
export type TouchVisibilityMode = 'AUTO' | 'ON' | 'OFF';

export interface HighScoreEntry {
  score: number;
  loop: number;
  difficulty: DifficultyMode;
}

export interface PersistedSettings {
  muted: boolean;
  difficulty: DifficultyMode;
  touchMode: TouchVisibilityMode;
  highScores: HighScoreEntry[];
}

const STORAGE_KEY = 'run-and-gun-stage1-save-v1';

const DEFAULT_HIGH_SCORES: readonly HighScoreEntry[] = [
  { score: 25000, loop: 2, difficulty: 'HARD' },
  { score: 15000, loop: 1, difficulty: 'NORMAL' },
  { score: 10000, loop: 1, difficulty: 'NORMAL' },
  { score: 5000, loop: 1, difficulty: 'NORMAL' },
  { score: 2000, loop: 1, difficulty: 'NORMAL' },
];

function cloneDefaults(): PersistedSettings {
  return {
    muted: false,
    difficulty: 'NORMAL',
    touchMode: 'AUTO',
    highScores: DEFAULT_HIGH_SCORES.map((entry) => ({ ...entry })),
  };
}

export function loadSettings(): PersistedSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;

    const difficulty: DifficultyMode = parsed.difficulty === 'HARD' ? 'HARD' : 'NORMAL';
    const touchMode: TouchVisibilityMode =
      parsed.touchMode === 'ON' || parsed.touchMode === 'OFF' ? parsed.touchMode : 'AUTO';
    const muted = Boolean(parsed.muted);
    const highScores =
      Array.isArray(parsed.highScores) && parsed.highScores.length > 0
        ? parsed.highScores
            .filter(
              (item): item is HighScoreEntry =>
                Boolean(item) &&
                typeof item.score === 'number' &&
                Number.isFinite(item.score) &&
                typeof item.loop === 'number',
            )
            .map((item): HighScoreEntry => ({
              score: Math.max(0, Math.round(item.score)),
              loop: Math.max(1, Math.round(item.loop)),
              difficulty: item.difficulty === 'HARD' ? 'HARD' : 'NORMAL',
            }))
            .sort((a, b) => b.score - a.score)
            .slice(0, 5)
        : DEFAULT_HIGH_SCORES.map((entry) => ({ ...entry }));

    return { muted, difficulty, touchMode, highScores };
  } catch {
    return cloneDefaults();
  }
}

export function saveSettings(settings: PersistedSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or restricted WebView errors cleanly.
  }
}

export function recordHighScore(
  settings: PersistedSettings,
  score: number,
  loop: number,
  difficulty: DifficultyMode,
): { isNewRecord: boolean; topScore: number } {
  const prevTop = settings.highScores[0]?.score ?? 0;
  const rounded = Math.max(0, Math.round(score));
  const isNewRecord = rounded > prevTop;

  if (rounded > 0) {
    settings.highScores.push({ score: rounded, loop, difficulty });
    settings.highScores.sort((a, b) => b.score - a.score);
    settings.highScores = settings.highScores.slice(0, 5);
    saveSettings(settings);
  }

  return {
    isNewRecord,
    topScore: settings.highScores[0]?.score ?? rounded,
  };
}

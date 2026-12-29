import { parseProgress, type Progress } from '../progress';
import { parseSettings, type Settings } from '../settings';

const SETTINGS_KEY = 'jump-n-bump-adventure.settings';
const PROGRESS_KEY = 'jump-n-bump-adventure.progress';

/** Returns null if nothing is stored. */
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch (error) {
    // Private windows may block storage; the game works without it.
    console.warn(`Could not read ${key}`, error);
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Could not save ${key}`, error);
  }
}

export function loadSettings(): Settings {
  return parseSettings(read(SETTINGS_KEY));
}

export function saveSettings(settings: Settings): void {
  write(SETTINGS_KEY, settings);
}

export function loadProgress(mapUrls: string[]): Progress | undefined {
  return parseProgress(read(PROGRESS_KEY), mapUrls);
}

/** Without progress, the next game starts from the beginning. */
export function saveProgress(progress: Progress | undefined): void {
  write(PROGRESS_KEY, progress ?? null);
}

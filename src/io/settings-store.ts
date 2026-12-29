import { parseSettings, type Settings } from '../settings';

const STORAGE_KEY = 'jump-n-bump-adventure.settings';

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch (error) {
    // Private windows may block storage; the game works without it.
    console.warn('Could not read the settings, using the defaults', error);
    return parseSettings(null);
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.warn('Could not save the settings', error);
  }
}

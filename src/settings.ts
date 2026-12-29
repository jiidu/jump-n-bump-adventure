export const MAX_VOLUME = 10;

export interface Settings {
  showFps: boolean;
  /** Volumes are whole steps from 0 to MAX_VOLUME. */
  musicVolume: number;
  soundVolume: number;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  showFps: true,
  musicVolume: 7,
  soundVolume: 10,
};

function isVolume(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_VOLUME;
}

/** Turns stored data into valid settings, using the default for anything missing or broken. */
export function parseSettings(stored: unknown): Settings {
  const source = (typeof stored === 'object' && stored !== null ? stored : {}) as Partial<
    Record<keyof Settings, unknown>
  >;
  const { showFps, musicVolume, soundVolume } = source;
  return {
    showFps: typeof showFps === 'boolean' ? showFps : DEFAULT_SETTINGS.showFps,
    musicVolume: isVolume(musicVolume) ? musicVolume : DEFAULT_SETTINGS.musicVolume,
    soundVolume: isVolume(soundVolume) ? soundVolume : DEFAULT_SETTINGS.soundVolume,
  };
}

interface SettingRow {
  describe(settings: Settings): string;
  change(settings: Settings, step: -1 | 1): Settings;
}

function volumeRow(label: string, key: 'musicVolume' | 'soundVolume'): SettingRow {
  return {
    describe: (settings) => `${label}: ${settings[key]}/${MAX_VOLUME}`,
    change: (settings, step) => ({
      ...settings,
      [key]: Math.max(0, Math.min(MAX_VOLUME, settings[key] + step)),
    }),
  };
}

const ROWS: SettingRow[] = [
  {
    describe: ({ showFps }) => `FPS meter: ${showFps ? 'on' : 'off'}`,
    change: (settings) => ({ ...settings, showFps: !settings.showFps }),
  },
  volumeRow('Music', 'musicVolume'),
  volumeRow('Sounds', 'soundVolume'),
];

/** Keeps track of the row being edited, apart from how the menu is drawn or controlled. */
export class SettingsMenu {
  selectedRow = 0;

  constructor(public settings: Settings) {}

  get lines(): string[] {
    return ROWS.map((row) => row.describe(this.settings));
  }

  select(step: -1 | 1): void {
    this.selectedRow = (this.selectedRow + step + ROWS.length) % ROWS.length;
  }

  change(step: -1 | 1): void {
    this.settings = ROWS[this.selectedRow]!.change(this.settings, step);
  }
}

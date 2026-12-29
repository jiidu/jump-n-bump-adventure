import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, MAX_VOLUME, SettingsMenu, parseSettings } from '../src/settings';
import { FpsCounter } from '../src/view/fps-counter';

describe('parseSettings', () => {
  it('keeps valid values and replaces broken ones', () => {
    expect(parseSettings({ showFps: false, musicVolume: 3, soundVolume: 99 })).toEqual({
      showFps: false,
      musicVolume: 3,
      soundVolume: DEFAULT_SETTINGS.soundVolume,
    });
    expect(parseSettings('nonsense')).toEqual(DEFAULT_SETTINGS);
  });
});

describe('SettingsMenu', () => {
  it('turns the FPS meter off and on', () => {
    const menu = new SettingsMenu(DEFAULT_SETTINGS);
    menu.change(1);
    expect(menu.settings.showFps).toBe(false);
    menu.change(-1);
    expect(menu.settings.showFps).toBe(true);
  });

  it('keeps volumes within their limits', () => {
    const menu = new SettingsMenu({ ...DEFAULT_SETTINGS, musicVolume: MAX_VOLUME });
    menu.select(1);
    menu.change(1);
    expect(menu.settings.musicVolume).toBe(MAX_VOLUME);
  });
});

describe('FpsCounter', () => {
  it('counts the frames of the last second', () => {
    const counter = new FpsCounter();
    for (let frame = 0; frame < 300; frame++) {
      counter.addFrame((frame * 1000) / 50);
    }
    expect(counter.fps).toBe(50);
  });
});

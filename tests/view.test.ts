import { describe, expect, it } from 'vitest';
import { SPRING_ANIMATION, BUNNY_ANIMATIONS, imageAt } from '../src/data/animations';
import { BUNNIES, createCast } from '../src/data/bunnies';
import { Camera, VIEW_HEIGHT, VIEW_WIDTH } from '../src/view/camera';
import { formatTime } from '../src/view/hud';

describe('imageAt', () => {
  it('loops from the restart frame', () => {
    const { fall } = BUNNY_ANIMATIONS;
    expect([0, 8, 18, 21, 24, 27, 30].map((ticks) => imageAt(fall, ticks))).toEqual([
      5, 6, 7, 6, 7, 6, 7,
    ]);
  });

  it('keeps the last frame of an animation without a loop', () => {
    expect(imageAt(SPRING_ANIMATION, Infinity)).toBe(5);
  });
});

describe('Camera', () => {
  it('never shows anything outside the level', () => {
    const camera = new Camera(1000, 600);
    camera.centreOn({ x: 0, y: 0 });
    expect(camera).toMatchObject({ x: 0, y: 0 });
    camera.centreOn({ x: 5000, y: 5000 });
    expect(camera).toMatchObject({ x: 1000 - VIEW_WIDTH, y: 600 - VIEW_HEIGHT });
  });
});

describe('formatTime', () => {
  it('shows minutes and seconds', () => {
    expect(formatTime(60 * 65)).toBe('1:05');
  });
});

describe('createCast', () => {
  it.each(BUNNIES)('gives enemies a different look when the player is %s', (bunny) => {
    const { player, walker, hopper } = createCast(bunny);
    expect(new Set([player, walker, hopper]).size).toBe(3);
  });
});

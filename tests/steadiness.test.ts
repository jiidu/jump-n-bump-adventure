import { describe, expect, it } from 'vitest';
import { World } from '../src/game/world';
import { Camera } from '../src/view/camera';
import { SpriteSheet } from '../src/view/sprites';
import { drawLevel } from './helpers/maps';

const IDLE = { left: false, right: false, jump: false, run: false };

/** Row of the screen a sprite at this height is drawn on. */
function drawnY(y: number): number {
  let result = NaN;
  const context = {
    drawImage: (...values: unknown[]) => (result = values[6] as number),
  } as unknown as CanvasRenderingContext2D;
  const frame = { x: 0, y: 0, width: 1, height: 1, hotspotX: 0, hotspotY: 0 };
  new SpriteSheet({} as CanvasImageSource, [frame]).draw(context, 0, 0, y);
  return result;
}

describe('bunnies do not shake', () => {
  it('when the player stands or an enemy walks', () => {
    const enemies = [{ kind: 'walker' as const, x: 96, y: 0 }];
    const level = drawLevel(['P........', '#########'], { enemies });
    // The highest random value keeps the enemy from jumping.
    const world = new World(level, () => 1);
    const rows = new Set<number>();
    const enemyGrounded = new Set<boolean>();
    for (let tick = 0; tick < 60; tick++) {
      world.update([IDLE]);
      rows.add(drawnY(world.players[0]!.y)).add(drawnY(world.enemies[0]!.y));
      enemyGrounded.add(world.enemies[0]!.isOnGround);
    }
    expect([...rows]).toEqual([0]);
    expect([...enemyGrounded]).toEqual([true]);
  });

  it('when the camera follows a running player', () => {
    const camera = new Camera(10_000, 256);
    const speed = 2.5;
    let x = 1000.3;
    camera.centreOn({ x, y: 0 });
    const screenX: number[] = [];
    for (let tick = 0; tick < 600; tick++) {
      x += speed;
      camera.follow({ x, y: 0 }, false);
      screenX.push(Math.floor(x) - camera.pixelX);
    }
    expect(new Set(screenX.slice(300)).size).toBe(1);
  });
});

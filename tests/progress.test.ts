import { describe, expect, it } from 'vitest';
import { World } from '../src/game/world';
import { parseProgress } from '../src/progress';
import { drawLevel } from './helpers/maps';

const MAPS = ['maps/a.tmj', 'maps/b.tmj'];

describe('parseProgress', () => {
  it('keeps the level, the bunny and the checkpoint', () => {
    const progress = { mapUrl: 'maps/b.tmj', bunny: 'Fizz', checkpoint: { x: 16, y: 32 } };
    expect(parseProgress(JSON.parse(JSON.stringify(progress)), MAPS)).toEqual(progress);
  });

  it('starts from the beginning when the level is gone or the data is broken', () => {
    expect(parseProgress({ mapUrl: 'maps/old.tmj', bunny: 'Fizz' }, MAPS)).toBeUndefined();
    expect(parseProgress('nonsense', MAPS)).toBeUndefined();
    expect(parseProgress(null, MAPS)).toBeUndefined();
  });

  it('replaces broken details with defaults', () => {
    const stored = { mapUrl: 'maps/a.tmj', bunny: 'Bugs', checkpoint: { x: 'far' } };
    expect(parseProgress(stored, MAPS)).toEqual({ mapUrl: 'maps/a.tmj', bunny: 'Dott' });
  });
});

describe('continuing a level', () => {
  const level = drawLevel(['P.....', '######'], { checkpoints: [{ x: 64, y: 0 }] });

  it('starts from the saved checkpoint', () => {
    const world = new World(level);
    world.continueFrom({ x: 64, y: 0 });
    expect(world.players[0]).toMatchObject({ x: 64, y: 0 });
    expect(world.activeCheckpoint).toBe(level.checkpoints[0]);
  });

  it('starts from the beginning if the checkpoint has been moved', () => {
    const world = new World(level);
    world.continueFrom({ x: 32, y: 0 });
    expect(world.players[0]).toMatchObject(level.spawn);
    expect(world.activeCheckpoint).toBeUndefined();
  });
});

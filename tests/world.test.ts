import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../src/game/events';
import type { PlayerInput } from '../src/game/player';
import { World } from '../src/game/world';
import { drawLevel } from './helpers/maps';

const IDLE: PlayerInput = { left: false, right: false, jump: false, run: false };

function play(world: World, input: Partial<PlayerInput>, ticks: number): GameEvent[] {
  const events: GameEvent[] = [];
  for (let tick = 0; tick < ticks; tick++) {
    events.push(...world.update([{ ...IDLE, ...input }]));
  }
  return events;
}

function highestPoint(world: World, input: Partial<PlayerInput>, ticks: number): number {
  let highest = Infinity;
  for (let tick = 0; tick < ticks; tick++) {
    play(world, input, 1);
    highest = Math.min(highest, world.players[0]!.y);
  }
  return highest;
}

const TALL_ROOM = [...new Array<string>(9).fill('#......#'), '#P.....#', '########'];

describe('player', () => {
  it('jumps just over three tiles high like in the original', () => {
    const world = new World(drawLevel(TALL_ROOM));
    const startY = world.players[0]!.y;
    const height = startY - highestPoint(world, { jump: true }, 60);
    expect(height).toBeGreaterThan(48);
    expect(height).toBeLessThan(52);
  });

  it('jumps lower when the key is released early', () => {
    const held = highestPoint(new World(drawLevel(TALL_ROOM)), { jump: true }, 60);
    const tapped = new World(drawLevel(TALL_ROOM));
    play(tapped, { jump: true }, 3);
    expect(highestPoint(tapped, {}, 60)).toBeGreaterThan(held + 16);
  });

  it('stops at walls', () => {
    const world = new World(drawLevel(['#P.#', '####']));
    play(world, { right: true, run: true }, 60);
    expect(Math.floor(world.players[0]!.x)).toBe(32);
  });

  it('is launched by springs', () => {
    const rows = [...TALL_ROOM.slice(0, 8), '#P.....#', '#s#####', '########'];
    const world = new World(drawLevel(rows));
    const events = play(world, {}, 5);
    expect(events.map(({ type }) => type)).toContain('spring');
  });

  it('floats in water', () => {
    const world = new World(drawLevel(['#P#', '#.#', '#~#', '#~#', '#~#', '###']));
    const events = play(world, {}, 400);
    expect(events.filter(({ type }) => type === 'splash')).toHaveLength(1);
    expect(world.players[0]!.y).toBeLessThan(32);
  });
});

describe('world', () => {
  it('lets the player stomp an enemy and bounce off it', () => {
    const level = drawLevel(['#P#', '#.#', '#.#', '###'], {
      enemies: [{ kind: 'walker', x: 16, y: 32 }],
    });
    const world = new World(level, () => 1);
    const events = play(world, {}, 30);
    expect(events).toContainEqual(expect.objectContaining({ type: 'stomp', chain: 1 }));
    expect(world.enemies).toHaveLength(0);
    expect(world.score).toBe(100);
  });

  it('lets an enemy bump the player with a single landing', () => {
    const level = drawLevel(['#.#', '#.#', '#P#', '###'], {
      enemies: [{ kind: 'hopper', x: 16, y: 0 }],
    });
    const world = new World(level, () => 1);
    const events = play(world, {}, 30);
    expect(events.map(({ type }) => type)).toEqual(['death']);
    expect(world.players[0]!.pose).toBe('dead');
    expect(world.enemies).toHaveLength(1);
  });

  it('only shoves bunnies that meet at the same height', () => {
    const level = drawLevel(['#....P...#', '##########'], {
      enemies: [{ kind: 'walker', x: 100, y: 0 }],
    });
    const world = new World(level, () => 1);
    const startX = world.players[0]!.x;
    const events = play(world, {}, 60);
    expect(events.filter(({ type }) => type !== 'skid')).toEqual([]);
    expect(world.players[0]!.x).toBeLessThan(startX);
  });

  it('makes enemies jump at a player close by', () => {
    const level = drawLevel(['#........#', '#........#', '#P.......#', '##########'], {
      enemies: [{ kind: 'walker', x: 80, y: 32 }],
    });
    const world = new World(level, () => 0);
    play(world, {}, 30);
    expect(world.enemies[0]!.y).toBeLessThan(32);
  });

  it('returns the player to the last checkpoint after a fall', () => {
    const level = drawLevel(['P....', '##...'], { checkpoints: [{ x: 16, y: 0 }] });
    const world = new World(level);
    const events = play(world, { right: true }, 90);
    expect(events.map(({ type }) => type)).toEqual(expect.arrayContaining(['checkpoint', 'death']));
    play(world, {}, 60);
    expect(world.players[0]).toMatchObject({ x: 16, y: 0, pose: 'stand' });
  });

  it('ends the game when all lives are gone', () => {
    const world = new World(drawLevel(['P....', '##...']));
    play(world, { right: true }, 120);
    expect(world.lives).toBe(2);
    const events = play(world, { right: true }, 500);
    expect(world.lives).toBe(0);
    expect(events.at(-1)).toMatchObject({ type: 'game-over' });
  });

  it('counts carrots and stops at the goal', () => {
    const level = drawLevel(['P..G', '####'], { carrots: [{ x: 24, y: 0 }] });
    const world = new World(level);
    const events = play(world, { right: true }, 60);
    expect(world.collectedCarrots).toBe(1);
    expect(world.isComplete).toBe(true);
    expect(world.score).toBe(1010);
    expect(events.at(-1)).toMatchObject({ type: 'goal' });
  });
});

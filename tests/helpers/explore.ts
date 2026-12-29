import { Player, type PlayerInput } from '../../src/game/player';
import type { Level, Point } from '../../src/level/level';

/** Ticks each choice of keys is held; short enough for precise jumps, long enough to be fast. */
const TICKS_PER_STEP = 6;
/**
 * Coarser cells are faster and still trustworthy: every route found was really played, so they
 * can only miss a way through, never invent one.
 */
const CELL_PX = 12;

const CHOICES: PlayerInput[] = [false, true].flatMap((jump) =>
  [
    { left: false, right: false, run: false },
    { left: true, right: false, run: false },
    { left: false, right: true, run: false },
    { left: true, right: false, run: true },
    { left: false, right: true, run: true },
  ].map((move) => ({ ...move, jump })),
);

function copyPlayer(player: Player): Player {
  return Object.assign(Object.create(Player.prototype) as Player, player);
}

/** States this similar lead to the same places, so only one of them is explored. */
function describeState(player: Player): string {
  return [
    Math.round(player.x / CELL_PX),
    Math.round(player.y / CELL_PX),
    Math.round(player.velocityX),
    Math.round(player.velocityY),
  ].join();
}

/**
 * Plays through every distinguishable situation and reports the positions the player can be in,
 * until `visit` returns true or nothing new is left.
 */
export function explore(level: Level, visit: (position: Point) => boolean): void {
  const ignoreEvents = () => {};
  const queue = [new Player(level.spawn)];
  const seen = new Set<string>();
  for (let player = queue.pop(); player; player = queue.pop()) {
    for (const choice of CHOICES) {
      const next = copyPlayer(player);
      for (let tick = 0; tick < TICKS_PER_STEP; tick++) {
        next.update(choice, level, ignoreEvents);
        if (visit(next)) {
          return;
        }
      }
      const state = describeState(next);
      if (next.y < level.heightPx && !seen.has(state)) {
        seen.add(state);
        queue.push(next);
      }
    }
  }
}

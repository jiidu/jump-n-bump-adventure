import type { Level } from './level';
import { isBlocking } from './terrain';
import { TILE_SIZE, type TiledMap } from './tiled';

/** Layers with this class mark the places the sky does not light directly. */
const CAVE_LAYER_CLASS = 'cave';

/** Brightness lost per tile. Light falls down a shaft further than it bends sideways. */
const LOSS_DOWN = 0.06;
const LOSS_ASIDE = 0.15;
const LOSS_IN_GROUND = 0.12;
/** Keeps the ground next to the open sky as bright as it is drawn. */
const EXPOSURE = 1.25;

const NEIGHBOURS = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

/**
 * Daylight in each cell of the map from 0 to 1, spread from the open sky through the openings of the
 * caves. Returns undefined if the map has no caves.
 */
export function computeDaylight(map: TiledMap, level: Level): number[] | undefined {
  const caveLayers = map.layers
    .filter((layer) => layer.kind === 'tiles')
    .filter(({ className }) => className === CAVE_LAYER_CLASS);
  if (caveLayers.length === 0) {
    return undefined;
  }
  const { columns, rows } = map;
  const daylight = new Array<number>(columns * rows).fill(0);
  const isGround: boolean[] = [];
  const queue: number[] = [];
  for (let index = 0; index < columns * rows; index++) {
    const x = (index % columns) * TILE_SIZE;
    const y = Math.floor(index / columns) * TILE_SIZE;
    isGround.push(isBlocking(level.terrainAt(x, y)));
    const isCave = caveLayers.some((layer) => layer.gids[index] !== 0);
    if (!isGround[index] && !isCave) {
      daylight[index] = 1;
      queue.push(index);
    }
  }
  // The loop also visits the cells it adds on the way.
  for (const next of queue) {
    for (const step of NEIGHBOURS) {
      const column = (next % columns) + step.x;
      const row = Math.floor(next / columns) + step.y;
      const index = row * columns + column;
      const isOutside = column < 0 || column >= columns || row < 0 || row >= rows;
      // Ground is lit from outside, but no light passes through it into a cave.
      if (isOutside || (isGround[next] && !isGround[index])) {
        continue;
      }
      const lossInAir = step.y > 0 ? LOSS_DOWN : LOSS_ASIDE;
      const light = daylight[next]! - (isGround[index] ? LOSS_IN_GROUND : lossInAir);
      if (light > daylight[index]!) {
        daylight[index] = light;
        queue.push(index);
      }
    }
  }
  return daylight.map((light) => Math.min(1, light * EXPOSURE));
}
